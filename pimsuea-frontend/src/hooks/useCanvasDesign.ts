import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useCart } from '../contexts/CartContext';
import Konva from 'konva';
import { MD5 } from 'crypto-js';
import api, {
    getProductTemplates,
    getProductById,
    uploadFile,
    r2ProxyUrl,
    getPrice,
    composePrintFiles,
    type PrintComposeSide,
} from '../services/api';
import {
    capturePrintZoneDataUrl,
    compositeSingleSide,
    loadMockupBackground,
    mockupOutputScale,
} from '../utils/mockupCompositor';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { toast } from 'sonner';
import { saveErrorReason, type SaveErrorReason } from '../lib/saveErrors';
import { clearDraft, readDraft, writeDraft } from '../lib/studioDraft';
import { track } from '../lib/analytics';
import { isLegacyDtfPrintingType } from '../constants/printing';
import type { ProductTemplate, Color } from '../types/api';
import type { CanvasImage, SerializableImage, CanvasPriceBreakdown } from '../types/canvas';
import {
    serializeCanvasImage,
    deserializeCanvasCoords,
    zoneFromTemplate,
    inferSaveScaleFactor,
    sideAabbFromSerializedLayers,
    type CanvasDataMeta,
} from '../utils/canvasCoords';
import {
    cloneSideLayers,
    snapshotKey,
    type CanvasHistorySnapshot,
} from '../utils/canvasHistory';
import {
    startStudioSession,
    endStudioSession,
    trackStudioCanvasReady,
    trackStudioArtworkAdded,
    trackStudioPreviewOpened,
    trackStudioSaveSucceeded,
    trackStudioSaveAutonamed,
    trackStudioSaveFailed,
    trackStudioAddToCart,
    trackStudioAddToCartFailed,
    trackStudioLeft,
    trackStudioCanvasBlank,
    trackStudioTemplateLoadFailed,
    trackStudioArtworkRestoreFailed,
    trackStudioUploadFailed,
    trackStudioMockupFailed,
    type StudioSource,
} from '../lib/studioAnalytics';

export const SIDE_ORDER = ['front', 'back'];

function isUntitledDesignName(name: string): boolean {
    const t = name.trim().toLowerCase();
    return !t || t === 'untitled design';
}

function buildAutoDesignName(): string {
    return `Design · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export type CartActionResult =
    | { ok: true }
    | { ok: false; reason: 'auth' | 'save' | 'dtf' | 'cart' | 'template' };

export function useCanvasDesign() {
    const { id } = useParams<{ id: string }>();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { addToCart, cartItems, updateCartItem } = useCart();
    const designIdParam = searchParams.get('designId');
    const printingTypeParam = (searchParams.get('printingType') || searchParams.get('printing_type'))?.toUpperCase();
    const { user, lastClaim } = useAuth();
    const { t } = useLanguage();
    const st = t.studioTools;

    // Block new DTF studio entry via URL param
    useEffect(() => {
        if (printingTypeParam === 'DTF' && !designIdParam && id) {
            navigate(`/studio/${id}?printingType=DTG`, { replace: true });
        }
    }, [printingTypeParam, designIdParam, id, navigate]);

    // Konva refs
    const stageRef = useRef<Konva.Stage>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const transformerRef = useRef<Konva.Transformer>(null);
    const bgNodeRef = useRef<Konva.Image>(null);
    const printZoneNodeRef = useRef<Konva.Rect>(null);
    const colorPickerRef = useRef<HTMLDivElement>(null);

    // Canvas state
    const [templates, setTemplates] = useState<ProductTemplate[]>([]);
    const [currentTemplate, setCurrentTemplate] = useState<ProductTemplate | null>(null);
    const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
    const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
    const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
    const [printZone, setPrintZone] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
    const [canvasImages, setCanvasImages] = useState<CanvasImage[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [liveSizeIn, setLiveSizeIn] = useState<{ w: number; h: number } | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    const [exportedUrl, setExportedUrl] = useState<string | null>(null);

    // Color selection
    const [activeColorIds, setActiveColorIds] = useState<Set<string>>(new Set());
    const [showColorPicker, setShowColorPicker] = useState(false);

    // Save state
    const [designId, setDesignId] = useState<string | null>(null);
    const [designName, setDesignName] = useState('Untitled Design');
    const [printingType, setPrintingType] = useState<string>(
        printingTypeParam === 'DTF' && !designIdParam ? 'DTG' : (printingTypeParam ?? 'DTG')
    );
    const [isSaving, setIsSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
    const [saveError, setSaveError] = useState<SaveErrorReason | null>(null);
    const [nameError, setNameError] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const markDirty = () => setIsDirty(true);

    // Pricing state
    const [priceBreakdown, setPriceBreakdown] = useState<CanvasPriceBreakdown | null>(null);
    const [priceLoading, setPriceLoading] = useState(false);

    // Order state
    const [availableSizes, setAvailableSizes] = useState<string[]>([]);
    const [selectedSize, setSelectedSize] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [isAddingToCart, setIsAddingToCart] = useState(false);
    const [cartError, setCartError] = useState<string | null>(null);
    const [priceRefreshSignal, setPriceRefreshSignal] = useState(0);
    const [shouldFocusDesignName, setShouldFocusDesignName] = useState(false);
    const lastPriceKeyRef = useRef('');
    const bumpPriceRefresh = () => setPriceRefreshSignal((n) => n + 1);

    // Mockup state
    const [showMockup, setShowMockup] = useState(false);
    const [mockupUrl, setMockupUrl] = useState<{ side: string; url: string }[]>([]);
    const [generatingMockup, setGeneratingMockup] = useState(false);

    // Per-side storage (keyed by side name e.g. "front"/"back" — shared across all colors)
    const sideCanvasImages = useRef<Record<string, CanvasImage[]>>({});
    const HISTORY_MAX = 50;
    const historyPastRef = useRef<CanvasHistorySnapshot[]>([]);
    const historyFutureRef = useRef<CanvasHistorySnapshot[]>([]);
    const [historyVersion, setHistoryVersion] = useState(0);
    const shouldResetHistoryAfterRestore = useRef(false);
    const pendingHistorySelection = useRef<string | null | undefined>(undefined);
    const finishPendingHistorySelection = (template: ProductTemplate) => {
        if (pendingHistorySelection.current === undefined) return;
        const sel = pendingHistorySelection.current;
        pendingHistorySelection.current = undefined;
        const imgs = sideCanvasImages.current[template.side] ?? [];
        setSelectedId(sel && imgs.some(ci => ci.id === sel) ? sel : null);
    };
    const sideZones = useRef<Record<string, { left: number; top: number; width: number; height: number }>>({});
    const pendingSideData = useRef<Record<string, SerializableImage[]>>({});
    const loadedCanvasMeta = useRef<CanvasDataMeta>({});
    const naturalImageSize = useRef({ width: 0, height: 0 });
    const lastScaleFactor = useRef<number | null>(null);
    const currentTemplateRef = useRef<ProductTemplate | null>(null);
    currentTemplateRef.current = currentTemplate;

    // Sidebar / library state
    const [showImageLibrary, setShowImageLibrary] = useState(false);
    const [showLayerPanel, setShowLayerPanel] = useState(false);
    const [userUploads, setUserUploads] = useState<{ name: string; url: string }[]>([]);
    const [loadingUploads, setLoadingUploads] = useState(false);
    const [uploadsError, setUploadsError] = useState<string | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const uploadInFlightRef = useRef(false);
    const [deleteImageName, setDeleteImageName] = useState<string | null>(null);
    const [dpiWarningFile, setDpiWarningFile] = useState<{ file: File; dpi: number } | null>(null);

    const studioSessionStarted = useRef(false);
    const studioOpenedAt = useRef(0);
    const blankCanvasReported = useRef(false);
    const containerBlankReported = useRef(false);

    const hasAnyArtwork = useCallback(() => {
        if (canvasImages.length > 0) return true;
        if (Object.values(sideCanvasImages.current).some((imgs) => imgs.length > 0)) return true;
        return Object.values(pendingSideData.current).some((pending) => (pending?.length ?? 0) > 0);
    }, [canvasImages]);

    const reportStudioExit = useCallback((
        exitType: 'back' | 'leave_modal' | 'pagehide',
        isDirtyNow: boolean,
    ) => {
        trackStudioLeft({
            had_artwork: hasAnyArtwork(),
            is_dirty: isDirtyNow,
            exit_type: exitType,
        });
    }, [hasAnyArtwork]);

    // ── Studio analytics session ─────────────────────────────────────────────
    useEffect(() => {
        if (!id || studioSessionStarted.current) return;
        studioSessionStarted.current = true;
        studioOpenedAt.current = Date.now();

        const navState = location.state as { studioSource?: StudioSource } | null;
        startStudioSession({
            product_id: id,
            design_id: designIdParam,
            is_existing: !!designIdParam,
            printing_type: printingTypeParam ?? printingType ?? 'DTG',
            source: navState?.studioSource ?? (designIdParam ? 'existing_design' : 'unknown'),
        });

        return () => {
            endStudioSession();
            studioSessionStarted.current = false;
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    // ── Blank canvas detector (template loaded but bg never appears) ─────────
    useEffect(() => {
        if (!currentTemplate || bgImage) return;
        const timer = window.setTimeout(() => {
            if (currentTemplateRef.current && !bgImage && !blankCanvasReported.current) {
                blankCanvasReported.current = true;
                trackStudioCanvasBlank('timeout');
            }
        }, 8000);
        return () => window.clearTimeout(timer);
    }, [currentTemplate, bgImage]);

    // ── Close color picker on outside click ──────────────────────────────────
    useEffect(() => {
        if (!showColorPicker) return;
        const handler = (e: MouseEvent) => {
            if (colorPickerRef.current && !colorPickerRef.current.contains(e.target as Node)) {
                setShowColorPicker(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [showColorPicker]);

    // ── Template loading ──────────────────────────────────────────────────────
    useEffect(() => {
        if (!id) return;
        Promise.all([
            getProductTemplates(id),
            getProductById(id).catch(() => null),
        ]).then(async ([data, product]) => {
            const sizes = product?.available_sizes?.length ? product.available_sizes : [];
            setAvailableSizes(sizes);
            const defaultSize = sizes[0] ?? '';
            if (defaultSize) setSelectedSize(defaultSize);

            setTemplates(data);
            // Prefer is_default → then front side → then first
            const defaultTemplate = data.find(t => t.is_default)
                ?? data.find(t => t.side?.toLowerCase() === 'front')
                ?? data[0] ?? null;
            let targetTemplate = defaultTemplate;
            if (defaultTemplate?.color?.id) {
                setSelectedColorId(defaultTemplate.color.id);
                setActiveColorIds(new Set([defaultTemplate.color.id]));
            }

            if (designIdParam) {
                try {
                    const { data: design } = await api.get(`/designs/${designIdParam}`);
                    setDesignId(designIdParam);
                    if (design.design_name) setDesignName(design.design_name);
                    if (design.printing_type) setPrintingType(design.printing_type);
                    // Drop saved colors the product no longer offers (e.g. discontinued colors)
                    const offeredColorIds = new Set(data.map(t => t.color?.id).filter(Boolean));
                    const savedColorIds: string[] = Array.isArray(design.available_colors)
                        ? design.available_colors.filter((id: string) => offeredColorIds.has(id))
                        : [];
                    if (savedColorIds.length > 0) {
                        setActiveColorIds(new Set(savedColorIds));
                    }
                    // Load price from stored print_dimensions if available
                    if (design.print_dimensions && design.printing_type) {
                        const colorId = savedColorIds[0] ?? defaultTemplate?.color?.id;
                        const productId = defaultTemplate?.product_id;
                        if (colorId && productId) {
                            const dims = Object.fromEntries(
                                Object.entries(design.print_dimensions as Record<string, { w: number; h: number }>)
                                    .filter(([, d]) => d.w > 0 && d.h > 0)
                            );
                            computePriceBreakdown(dims, productId, colorId, design.printing_type, defaultSize);
                        }
                    }

                    const canvasData = design.canvas_data;
                    loadedCanvasMeta.current = {
                        version: canvasData?.version,
                        stageScaleFactor: canvasData?.stageScaleFactor,
                    };
                    const firstColorId = savedColorIds[0] ?? null;
                    if (canvasData?.renderer === 'konva') {
                        shouldResetHistoryAfterRestore.current = true;
                        if (canvasData.sides) {
                            if (canvasData.activeSide) {
                                // New format: sides keyed by side name ("front"/"back")
                                pendingSideData.current = canvasData.sides;
                                const saved = (firstColorId ? data.find(t => t.side === canvasData.activeSide && t.color?.id === firstColorId) : null)
                                    ?? data.find(t => t.side === canvasData.activeSide)
                                    ?? data.find(t => canvasData.sides[t.side]);
                                if (saved) { targetTemplate = saved; setSelectedColorId(saved.color?.id ?? null); }
                            } else {
                                // Old format: sides keyed by template ID — convert
                                const converted: Record<string, SerializableImage[]> = {};
                                for (const [key, imgs] of Object.entries(canvasData.sides as Record<string, SerializableImage[]>)) {
                                    const tmpl = data.find(t => t.id === key);
                                    if (tmpl) converted[tmpl.side] = imgs;
                                }
                                pendingSideData.current = converted;
                                const saved = data.find(t => t.id === canvasData.activeTemplateId)
                                    ?? (firstColorId ? data.find(t => canvasData.sides[t.id] && t.color?.id === firstColorId) : null)
                                    ?? data.find(t => canvasData.sides[t.id]);
                                if (saved) { targetTemplate = saved; setSelectedColorId(saved.color?.id ?? null); }
                            }
                        } else if (canvasData.templateId && canvasData.images?.length) {
                            // Oldest single-side format
                            const tmpl = data.find(t => t.id === canvasData.templateId);
                            if (tmpl) {
                                pendingSideData.current = { [tmpl.side]: canvasData.images };
                                targetTemplate = tmpl;
                                setSelectedColorId(tmpl.color?.id ?? null);
                            }
                        }
                    }
                } catch (err) {
                    console.error('[CanvasDesign] Failed to load design:', err);
                }
            }

            // Unsaved local draft for this product/design → restore it on top.
            const draft = id ? readDraft(id, designIdParam) : null;
            if (draft) {
                pendingSideData.current = draft.sides;
                loadedCanvasMeta.current = { version: '3' };
                shouldResetHistoryAfterRestore.current = true;
                if (draft.designName) setDesignName(draft.designName);
                if (draft.colorIds.length) setActiveColorIds(new Set(draft.colorIds));
                const saved = data.find(t => t.side === draft.activeSide && (!draft.colorIds[0] || t.color?.id === draft.colorIds[0]))
                    ?? data.find(t => t.side === draft.activeSide);
                if (saved) { targetTemplate = saved; setSelectedColorId(saved.color?.id ?? null); }
                setIsDirty(true);
                track('draft_restored', { has_design: Boolean(designIdParam) });
                toast(st.draftRestored, {
                    action: { label: st.draftDiscard, onClick: () => { clearDraft(id!, designIdParam); window.location.reload(); } },
                });
            }

            setCurrentTemplate(targetTemplate);
        });
    }, [id, designIdParam]);

    const recalculateStageSize = useCallback((rescaleImages = false) => {
        const template = currentTemplateRef.current;
        const { width: imgW, height: imgH } = naturalImageSize.current;
        if (!template || !imgW || !imgH || !containerRef.current) return;

        const containerW = containerRef.current.clientWidth;
        const containerH = containerRef.current.clientHeight;
        if (containerW < 16 || containerH < 16) {
            if (!containerBlankReported.current) {
                containerBlankReported.current = true;
                trackStudioCanvasBlank('container_too_small');
            }
            return;
        }

        const sf = Math.min(containerW / imgW, containerH / imgH, 1) * 0.95;
        if (!Number.isFinite(sf) || sf <= 0) return;

        if (rescaleImages && lastScaleFactor.current && lastScaleFactor.current !== sf) {
            const ratio = sf / lastScaleFactor.current;
            const rescale = (images: CanvasImage[]) =>
                images.map(ci => ({
                    ...ci,
                    x: ci.x * ratio,
                    y: ci.y * ratio,
                    width: ci.width * ratio,
                    height: ci.height * ratio,
                }));
            setCanvasImages(prev => {
                const updated = rescale(prev);
                sideCanvasImages.current[template.side] = updated;
                return updated;
            });
            for (const side of Object.keys(sideZones.current)) {
                const zone = sideZones.current[side];
                if (zone) {
                    sideZones.current[side] = {
                        left: zone.left * ratio,
                        top: zone.top * ratio,
                        width: zone.width * ratio,
                        height: zone.height * ratio,
                    };
                }
            }
        }

        lastScaleFactor.current = sf;
        setStageSize({ width: imgW * sf, height: imgH * sf });
        const pz = template.print_area_config;
        const pzScaled = { left: pz.x * sf, top: pz.y * sf, width: pz.width * sf, height: pz.height * sf };
        setPrintZone(pzScaled);
        sideZones.current[template.side] = pzScaled;
    }, []);

    // ── Background image + side restore ──────────────────────────────────────
    const restoreSideImages = useCallback((template: ProductTemplate) => {
        const pending = pendingSideData.current[template.side];
        const zone = sideZones.current[template.side];
        const sf = lastScaleFactor.current;
        const { width: imgW, height: imgH } = naturalImageSize.current;

        if (!pending?.length) {
            setCanvasImages(sideCanvasImages.current[template.side] ?? []);
            finishPendingHistorySelection(template);
            if (shouldResetHistoryAfterRestore.current) {
                shouldResetHistoryAfterRestore.current = false;
                historyPastRef.current = [];
                historyFutureRef.current = [];
                setHistoryVersion(v => v + 1);
            }
            return;
        }
        if (!zone || !sf || !imgW || !imgH) return;

        delete pendingSideData.current[template.side];
        const meta = loadedCanvasMeta.current;
        const legacySfSave = meta.stageScaleFactor ?? inferSaveScaleFactor(pending, imgW, imgH);

        Promise.all(
            pending.map((d) => {
                const coords = deserializeCanvasCoords(d, zone, {
                    ...meta,
                    stageScaleFactor: legacySfSave,
                    imgW,
                    imgH,
                    sfLoad: sf,
                });
                const src = d.src;
                return new Promise<CanvasImage | null>((resolve) => {
                    const i = new window.Image();
                    i.crossOrigin = 'anonymous';
                    i.onload = () => resolve({
                        id: d.id,
                        image: i,
                        src,
                        ...coords,
                        rotation: d.rotation ?? 0,
                    });
                    i.onerror = () => {
                        console.error('[CanvasDesign] Failed to restore layer image:', d.src);
                        resolve(null);
                    };
                    i.src = r2ProxyUrl(src);
                });
            }),
        ).then(results => {
            const loaded = results.filter((ci): ci is CanvasImage => ci !== null);
            if (loaded.length < pending.length) {
                console.warn(`[CanvasDesign] Restored ${loaded.length}/${pending.length} layer(s) on ${template.side}`);
                trackStudioArtworkRestoreFailed(loaded.length, pending.length);
            }
            sideCanvasImages.current[template.side] = loaded;
            setCanvasImages(loaded);
            finishPendingHistorySelection(template);
            if (shouldResetHistoryAfterRestore.current) {
                shouldResetHistoryAfterRestore.current = false;
                historyPastRef.current = [];
                historyFutureRef.current = [];
                setHistoryVersion(v => v + 1);
            }
        });
    }, []);

    useEffect(() => {
        if (!currentTemplate) return;
        const template = currentTemplate;
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            naturalImageSize.current = { width: img.width, height: img.height };
            lastScaleFactor.current = null;
            setBgImage(img);
            setSelectedId(null);

            const finishLayout = () => {
                recalculateStageSize(false);
                restoreSideImages(template);
                if (studioOpenedAt.current) {
                    trackStudioCanvasReady(Date.now() - studioOpenedAt.current);
                }
            };

            // Wait for container layout to settle (especially mobile) before restoring layers
            requestAnimationFrame(() => {
                requestAnimationFrame(finishLayout);
            });
        };
        img.onerror = () => {
            console.error('[CanvasDesign] image load failed:', template.image_url);
            trackStudioTemplateLoadFailed();
        };
        img.src = r2ProxyUrl(template.image_url);
    }, [currentTemplate, recalculateStageSize, restoreSideImages]);

    // ── Resize stage when container changes (rotation, browser chrome) ───────
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => recalculateStageSize(true));
        ro.observe(el);
        return () => ro.disconnect();
    }, [recalculateStageSize]);

    // ── Transformer attachment ────────────────────────────────────────────────
    useEffect(() => {
        const tr = transformerRef.current;
        const stage = stageRef.current;
        if (!tr || !stage) return;
        if (selectedId) {
            const node = stage.findOne(`#${selectedId}`);
            if (node) { tr.nodes([node]); tr.getLayer()?.batchDraw(); }
        } else {
            tr.nodes([]); tr.getLayer()?.batchDraw();
        }
        setLiveSizeIn(null);
    }, [selectedId]);

    // ── Guest → account: uploaded files moved to the new user's folder ───────
    useEffect(() => {
        if (!lastClaim || lastClaim.from === lastClaim.to) return;
        const fix = (src: string) => src.split(`uploads/${lastClaim.from}/`).join(`uploads/${lastClaim.to}/`);
        setCanvasImages((imgs) => imgs.map((ci) => ({ ...ci, src: fix(ci.src) })));
        for (const side of Object.keys(sideCanvasImages.current)) {
            sideCanvasImages.current[side] = sideCanvasImages.current[side].map((ci) => ({ ...ci, src: fix(ci.src) }));
        }
        for (const side of Object.keys(pendingSideData.current)) {
            pendingSideData.current[side] = pendingSideData.current[side].map((img) => ({ ...img, src: fix(img.src) }));
        }
    }, [lastClaim]);

    // ── Fetch user uploads ────────────────────────────────────────────────────
    const fetchUserUploads = async () => {
        if (!user) return;
        setLoadingUploads(true);
        setUploadsError(null);
        try {
            const { data } = await api.get<{ name: string; url: string }[]>('/uploads/assets');
            setUserUploads(data);
        } catch (err) {
            console.error('[CanvasDesign] fetchUserUploads failed:', err);
            setUploadsError('library_load_failed');
        } finally {
            setLoadingUploads(false);
        }
    };

    useEffect(() => {
        if (showImageLibrary && user) fetchUserUploads();
    }, [showImageLibrary, user?.id]);

    // ── Derived values ────────────────────────────────────────────────────────
    const pxPerInch = printZone && currentTemplate
        ? printZone.width / ((currentTemplate.print_area_config.physical_w_cm ?? 30.48) / 2.54)
        : null;

    const selectedImage = canvasImages.find(ci => ci.id === selectedId);
    const selectedSizeIn = selectedImage && pxPerInch
        ? { w: selectedImage.width / pxPerInch, h: selectedImage.height / pxPerInch }
        : null;
    const displaySizeIn = liveSizeIn ?? selectedSizeIn;

    const currentSides = (selectedColorId != null
        ? templates.filter(t => t.color?.id === selectedColorId)
        : templates
    ).slice().sort((a, b) => {
        const ai = SIDE_ORDER.indexOf(a.side?.toLowerCase() ?? '');
        const bi = SIDE_ORDER.indexOf(b.side?.toLowerCase() ?? '');
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });

    const uniqueColors: Color[] = Array.from(
        new Map(templates.map(t => [t.color?.id, t.color])).values()
    ).filter((c): c is Color => !!c);

    const saveCurrentSide = () => {
        if (currentTemplate) sideCanvasImages.current[currentTemplate.side] = canvasImages;
    };

    // Keep an unsaved draft on this device while the user works (debounced).
    const flushDraft = () => {
        if (!isDirty || !id || !currentTemplate) return;
        writeDraft({
            productId: id,
            designId,
            designName,
            activeSide: currentTemplate.side,
            colorIds: Array.from(activeColorIds),
            sides: collectSerializedSides(),
        });
    };
    useEffect(() => {
        if (!isDirty || !id || !currentTemplate) return;
        const timer = setTimeout(flushDraft, 500);
        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- serialize on content changes only
    }, [isDirty, canvasImages, designName, activeColorIds, currentTemplate?.side]);

    const discardDraft = () => { if (id) clearDraft(id, designId); };

    const bumpHistory = () => setHistoryVersion(v => v + 1);

    const captureHistorySnapshot = (): CanvasHistorySnapshot | null => {
        if (!currentTemplate) return null;
        saveCurrentSide();
        return {
            sides: cloneSideLayers(sideCanvasImages.current),
            activeSide: currentTemplate.side,
            selectedId,
        };
    };

    const resetHistoryStacks = useCallback(() => {
        historyPastRef.current = [];
        historyFutureRef.current = [];
        bumpHistory();
    }, []);

    const pushHistoryBeforeEdit = useCallback(() => {
        const snap = captureHistorySnapshot();
        if (!snap) return;
        const key = snapshotKey(snap);
        const past = historyPastRef.current;
        if (past.length > 0 && snapshotKey(past[past.length - 1]) === key) return;
        past.push(snap);
        if (past.length > HISTORY_MAX) past.shift();
        historyFutureRef.current = [];
        bumpHistory();
    }, [currentTemplate, canvasImages, selectedId]);

    const applyHistorySnapshot = useCallback((snap: CanvasHistorySnapshot) => {
        sideCanvasImages.current = cloneSideLayers(snap.sides);
        const forSide = sideCanvasImages.current[snap.activeSide] ?? [];
        const tmpl = templates.find(t => t.side === snap.activeSide && t.color?.id === selectedColorId)
            ?? templates.find(t => t.side === snap.activeSide);
        const sideChanged = tmpl && currentTemplate?.side !== snap.activeSide;

        if (sideChanged && tmpl) {
            pendingHistorySelection.current = snap.selectedId;
            setCurrentTemplate(tmpl);
        } else {
            setCanvasImages(forSide);
            setSelectedId(
                snap.selectedId && forSide.some(ci => ci.id === snap.selectedId) ? snap.selectedId : null,
            );
        }
        markDirty();
        bumpPriceRefresh();
    }, [templates, selectedColorId, currentTemplate]);

    const undo = useCallback(() => {
        const past = historyPastRef.current;
        if (past.length === 0) return;
        const current = captureHistorySnapshot();
        if (current) historyFutureRef.current.push(current);
        const target = past.pop()!;
        applyHistorySnapshot(target);
        bumpHistory();
    }, [applyHistorySnapshot, currentTemplate, canvasImages, selectedId]);

    const redo = useCallback(() => {
        const future = historyFutureRef.current;
        if (future.length === 0) return;
        const current = captureHistorySnapshot();
        if (current) historyPastRef.current.push(current);
        const target = future.pop()!;
        applyHistorySnapshot(target);
        bumpHistory();
    }, [applyHistorySnapshot, currentTemplate, canvasImages, selectedId]);

    const canUndo = historyPastRef.current.length > 0;
    const canRedo = historyFutureRef.current.length > 0;
    void historyVersion;

    // ── Layer helpers ─────────────────────────────────────────────────────────
    const moveLayer = (layerId: string, delta: 'forward' | 'backward') => {
        pushHistoryBeforeEdit();
        markDirty();
        setCanvasImages(prev => {
            const idx = prev.findIndex(ci => ci.id === layerId);
            if (idx === -1) return prev;
            const arr = [...prev];
            if (delta === 'forward' && idx < arr.length - 1) {
                [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
            } else if (delta === 'backward' && idx > 0) {
                [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
            }
            return arr;
        });
    };

    const handleDesignNameChange = (name: string) => {
        setDesignName(name);
        setNameError(false);
        markDirty();
    };

    // ── Side / color helpers ──────────────────────────────────────────────────
    const handleSideChange = (template: ProductTemplate) => {
        saveCurrentSide();
        setCurrentTemplate(template);
        bumpPriceRefresh();
    };

    const handleColorSelect = (colorId: string) => {
        saveCurrentSide();
        setSelectedColorId(colorId);
        markDirty();
        const sameSide = templates.find(t => t.color?.id === colorId && t.side === currentTemplate?.side);
        const first = sameSide ?? templates.find(t => t.color?.id === colorId);
        if (first) setCurrentTemplate(first);
        bumpPriceRefresh();
    };

    const handleSizeSelect = (size: string) => {
        setSelectedSize(size);
        bumpPriceRefresh();
    };

    const handleColorAdd = (colorId: string) => {
        setActiveColorIds(prev => new Set([...prev, colorId]));
        handleColorSelect(colorId);
    };

    const handleColorRemove = (colorId: string) => {
        const next = new Set(activeColorIds);
        next.delete(colorId);
        setActiveColorIds(next);
        if (selectedColorId === colorId) handleColorSelect([...next][0]);
    };

    // ── Image helpers ─────────────────────────────────────────────────────────
    type PlaceOptions = {
        method?: 'upload' | 'library';
        /** Replace this layer, keeping its centre and height. */
        replaceId?: string;
        /** Fraction of the print zone width to fill (default: fit, max natural size). */
        widthFraction?: number;
        /** Vertical centre as a fraction of the print zone height (default 0.5). */
        centerY?: number;
    };

    /** Loads an uploaded image URL and places it on the current side (new layer or in-place replace). */
    const placeLayerFromUrl = (url: string, opts: PlaceOptions = {}): Promise<string | null> => new Promise((resolve) => {
        if (!printZone) { resolve(null); return; }
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onerror = () => resolve(null);
        img.onload = () => {
            pushHistoryBeforeEdit();
            const replaced = opts.replaceId ? canvasImages.find((ci) => ci.id === opts.replaceId) : undefined;
            let w: number, h: number, x: number, y: number;
            if (replaced) {
                h = replaced.height;
                w = img.width * (h / img.height);
                x = replaced.x + replaced.width / 2 - w / 2;
                y = replaced.y;
            } else {
                const fit = Math.min(printZone.width / img.width, printZone.height / img.height, 1);
                const scale = opts.widthFraction
                    ? Math.min((printZone.width * opts.widthFraction) / img.width, printZone.height / img.height)
                    : fit;
                w = img.width * scale;
                h = img.height * scale;
                x = printZone.left + (printZone.width - w) / 2;
                y = printZone.top + printZone.height * (opts.centerY ?? 0.5) - h / 2;
            }
            const id = replaced?.id ?? Math.random().toString(36).substring(7);
            const layer: CanvasImage = {
                id, image: img, src: url, x, y, width: w, height: h,
                rotation: replaced?.rotation ?? 0,
            };
            setCanvasImages(prev => {
                const next = replaced ? prev.map((ci) => (ci.id === id ? layer : ci)) : [...prev, layer];
                if (!replaced) trackStudioArtworkAdded(opts.method ?? 'library', next.length);
                return next;
            });
            setSelectedId(id);
            markDirty();
            bumpPriceRefresh();
            resolve(id);
        };
        img.src = r2ProxyUrl(url);
    });

    const addImageFromUrl = (url: string, method: 'upload' | 'library' = 'library') => {
        void placeLayerFromUrl(url, { method });
    };

    const removeCanvasLayer = (layerId: string) => {
        pushHistoryBeforeEdit();
        setCanvasImages((prev) => prev.filter((ci) => ci.id !== layerId));
        setSelectedId((prev) => (prev === layerId ? null : prev));
        markDirty();
        bumpPriceRefresh();
    };

    const handleSidebarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';
        await handleFileChosen(file);
    };

    /** File from the picker or a drag & drop: DPI check, then upload + place. */
    const handleFileChosen = async (file: File) => {
        if (!file.type.startsWith('image/')) return;
        const physW_cm = currentTemplate?.print_area_config?.physical_w_cm ?? 30.48;
        const physH_cm = currentTemplate?.print_area_config?.physical_h_cm ?? 40.64;
        const dpi = await new Promise<number>(resolve => {
            const img = new window.Image();
            const url = URL.createObjectURL(file);
            img.onload = () => { URL.revokeObjectURL(url); resolve(Math.min(img.naturalWidth / (physW_cm / 2.54), img.naturalHeight / (physH_cm / 2.54))); };
            img.onerror = () => { URL.revokeObjectURL(url); resolve(Infinity); };
            img.src = url;
        });
        if (dpi < 150) { setDpiWarningFile({ file, dpi: Math.round(dpi) }); return; }
        await proceedWithUpload(file);
    };

    const proceedWithUpload = async (file: File) => {
        if (uploadInFlightRef.current || isUploading) return;
        uploadInFlightRef.current = true;
        setDpiWarningFile(null);
        setIsUploading(true);
        try {
            const url = await uploadFile(file, 'asset');
            addImageFromUrl(url, 'upload');
            fetchUserUploads();
        } catch (err) {
            console.error('[CanvasDesign] upload failed:', err);
            const status = (err as { response?: { status?: number } })?.response?.status;
            trackStudioUploadFailed(status ? `http_${status}` : 'unknown');
            const reason = saveErrorReason(err);
            toast.error(st.uploadFailed.replace('{reason}', st.saveErrors[reason]));
        } finally {
            uploadInFlightRef.current = false;
            setIsUploading(false);
        }
    };

    const confirmDeleteImage = async () => {
        if (!deleteImageName) return;
        try {
            await api.delete(`/uploads/assets/${encodeURIComponent(deleteImageName)}`);
            setUserUploads(prev => prev.filter(f => f.name !== deleteImageName));
        } catch (err) {
            console.error('[CanvasDesign] delete failed:', err);
        } finally {
            setDeleteImageName(null);
        }
    };

    // ── Stage event handlers (called from CanvasStage) ────────────────────────
    const handleStageDragEnd = (imgId: string, x: number, y: number) => {
        pushHistoryBeforeEdit();
        setCanvasImages(prev => prev.map(item => item.id === imgId ? { ...item, x, y } : item));
        markDirty();
    };

    const handleStageTransform = (scaledW: number, scaledH: number) => {
        if (!pxPerInch) return;
        setLiveSizeIn({ w: Math.max(10, scaledW) / pxPerInch, h: Math.max(10, scaledH) / pxPerInch });
    };

    const handleStageTransformEnd = (imgId: string, x: number, y: number, scaledW: number, scaledH: number, rotation: number) => {
        pushHistoryBeforeEdit();
        setCanvasImages(prev => prev.map(item =>
            item.id === imgId ? { ...item, x, y, width: Math.max(10, scaledW), height: Math.max(10, scaledH), rotation } : item
        ));
        setLiveSizeIn(null);
        markDirty();
        bumpPriceRefresh();
    };

    const applySizeIn = (w: number, h: number, opts: { keepCenter?: boolean } = {}) => {
        if (!selectedId || !pxPerInch) return;
        pushHistoryBeforeEdit();
        setCanvasImages(prev => prev.map(ci => {
            if (ci.id !== selectedId) return ci;
            const width = Math.max(10, w * pxPerInch);
            const height = Math.max(10, h * pxPerInch);
            if (!opts.keepCenter) return { ...ci, width, height };
            return { ...ci, width, height, x: ci.x + (ci.width - width) / 2, y: ci.y + (ci.height - height) / 2 };
        }));
        markDirty();
        bumpPriceRefresh();
    };

    // ── Print helpers ─────────────────────────────────────────────────────────
    const computeSideAabb = (
        images: CanvasImage[],
        pzScaled: { left: number; top: number; width: number; height: number },
        physW_cm: number, physH_cm: number,
        imgZoneW: number, imgZoneH: number,
    ): { w: number; h: number; x_cm: number; y_cm: number; px_x: number; px_y: number; px_w: number; px_h: number } | null => {
        if (!images.length) return null;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const ci of images) {
            minX = Math.min(minX, ci.x); minY = Math.min(minY, ci.y);
            maxX = Math.max(maxX, ci.x + ci.width); maxY = Math.max(maxY, ci.y + ci.height);
        }
        const cx = Math.max(minX, pzScaled.left);
        const cy = Math.max(minY, pzScaled.top);
        const cx2 = Math.min(maxX, pzScaled.left + pzScaled.width);
        const cy2 = Math.min(maxY, pzScaled.top + pzScaled.height);
        if (cx2 <= cx || cy2 <= cy) return null;
        const rx = cx - pzScaled.left, ry = cy - pzScaled.top;
        const rw = cx2 - cx, rh = cy2 - cy;
        const sfW = imgZoneW / pzScaled.width, sfH = imgZoneH / pzScaled.height;
        return {
            w: rw * physW_cm / pzScaled.width, h: rh * physH_cm / pzScaled.height,
            x_cm: rx * physW_cm / pzScaled.width, y_cm: ry * physH_cm / pzScaled.height,
            px_x: Math.round(rx * sfW), px_y: Math.round(ry * sfH),
            px_w: Math.round(rw * sfW), px_h: Math.round(rh * sfH),
        };
    };

    const collectSerializedSides = (): Record<string, SerializableImage[]> => {
        saveCurrentSide();
        const sf = lastScaleFactor.current ?? 1;
        const result: Record<string, SerializableImage[]> = {};

        for (const [sideName, imgs] of Object.entries(sideCanvasImages.current)) {
            if (!imgs.length) continue;
            const zone = sideZones.current[sideName]
                ?? (() => {
                    const tmpl = templates.find(t => t.side === sideName && t.color?.id === selectedColorId)
                        ?? templates.find(t => t.side === sideName);
                    return tmpl ? zoneFromTemplate(tmpl.print_area_config, sf) : null;
                })();
            if (!zone) {
                result[sideName] = imgs.map((ci) => ({
                    id: ci.id,
                    src: ci.src,
                    x: ci.x,
                    y: ci.y,
                    width: ci.width,
                    height: ci.height,
                    rotation: ci.rotation ?? 0,
                }));
            } else {
                result[sideName] = imgs.map((ci) => serializeCanvasImage(ci, zone));
            }
        }

        for (const [sideName, pending] of Object.entries(pendingSideData.current)) {
            if (!pending?.length) continue;
            if ((sideCanvasImages.current[sideName] ?? []).length > 0) continue;
            result[sideName] = pending;
        }

        return result;
    };

    const sideAabbForSerializedSide = (
        sideName: string,
        layers: SerializableImage[],
    ): ReturnType<typeof computeSideAabb> | null => {
        const tmpl = templates.find(t => t.side === sideName && t.color?.id === selectedColorId)
            ?? templates.find(t => t.side === sideName);
        if (!tmpl) return null;
        const pzT = tmpl.print_area_config;
        const physW = pzT.physical_w_cm ?? 30.48;
        const physH = pzT.physical_h_cm ?? 40.64;
        const imgZoneW = pzT.width;
        const imgZoneH = pzT.height;
        const sf = lastScaleFactor.current ?? 1;
        const hydrated = sideCanvasImages.current[sideName] ?? [];
        const isCurrent = currentTemplate?.side === sideName;

        if (isCurrent && printZone && hydrated.length) {
            return computeSideAabb(
                canvasImages,
                printZone,
                physW,
                physH,
                imgZoneW,
                imgZoneH,
            );
        }
        if (hydrated.length) {
            const zone = sideZones.current[sideName] ?? zoneFromTemplate(pzT, sf);
            return computeSideAabb(hydrated, zone, physW, physH, imgZoneW, imgZoneH);
        }
        const sfSave = loadedCanvasMeta.current.stageScaleFactor ?? sf;
        const legacyZone = zoneFromTemplate(pzT, sfSave);
        return sideAabbFromSerializedLayers(
            layers,
            physW,
            physH,
            imgZoneW,
            imgZoneH,
            legacyZone,
        );
    };

    const buildComposeSides = (
        serializedSides: Record<string, SerializableImage[]>,
    ): Record<string, PrintComposeSide> => {
        const composeSides: Record<string, PrintComposeSide> = {};
        for (const [sideName, layers] of Object.entries(serializedSides)) {
            if (!layers.length) continue;
            const tmpl = templates.find(t => t.side === sideName && t.color?.id === selectedColorId)
                ?? templates.find(t => t.side === sideName);
            if (!tmpl) continue;
            const validLayers = layers.filter(l =>
                l.src &&
                l.relX != null && l.relY != null &&
                l.relW != null && l.relH != null,
            );
            if (!validLayers.length) continue;
            const pz = tmpl.print_area_config;
            composeSides[sideName.toLowerCase()] = {
                physical_w_cm: pz.physical_w_cm ?? 30.48,
                physical_h_cm: pz.physical_h_cm ?? 40.64,
                layers: validLayers.map(l => ({
                    src: l.src,
                    relX: l.relX!,
                    relY: l.relY!,
                    relW: l.relW!,
                    relH: l.relH!,
                    rotation: l.rotation ?? 0,
                })),
            };
        }
        return composeSides;
    };

    const collectPrintDimensionsForPricing = useCallback((): Record<string, { w: number; h: number }> => {
        if (!currentTemplate || !printZone) return {};
        const serialized = collectSerializedSides();
        const print_dimensions: Record<string, { w: number; h: number }> = {};
        for (const [sideName, layers] of Object.entries(serialized)) {
            if (!layers.length) continue;
            const aabb = sideAabbForSerializedSide(sideName, layers);
            if (aabb) print_dimensions[sideName.toLowerCase()] = { w: aabb.w, h: aabb.h };
        }
        return print_dimensions;
    }, [canvasImages, currentTemplate, printZone, selectedColorId, templates]);

    // ── Price calculation ─────────────────────────────────────────────────────
    const computePriceBreakdown = async (
        printDimensions: Record<string, { w: number; h: number }>,
        productId: string,
        colorId: string,
        pType: string,
        size?: string,
        livePricing = false,
    ) => {
        const sizeToUse = size ?? selectedSize;
        if (!sizeToUse) return;
        const entries = Object.entries(printDimensions).filter(([, d]) => d.w > 0 && d.h > 0);
        if (!entries.length) {
            setPriceBreakdown(null);
            return;
        }
        setPriceLoading(true);
        try {
            const sideResults: CanvasPriceBreakdown['sides'] = [];
            let shirt_per_unit = 0;
            for (const [side, dims] of entries) {
                try {
                    const bd = await getPrice({
                        printingType: pType as 'DTG' | 'DTF',
                        aabb_w_cm: dims.w,
                        aabb_h_cm: dims.h,
                        quantity: 1,
                        productId,
                        color_id: colorId,
                        size: sizeToUse,
                        ...(livePricing ? { live: true } : {}),
                    });
                    shirt_per_unit = bd.shirt_per_unit;
                    sideResults.push({ side, tier: bd.tier, print_per_unit: bd.print_per_unit });
                } catch { /* skip sides with no pricing match */ }
            }
            if (sideResults.length > 0) {
                const total_print_per_unit = sideResults.reduce((s, r) => s + r.print_per_unit, 0);
                const selectedColor = templates.find(t => t.color?.id === colorId)?.color ?? null;
                setPriceBreakdown({
                    sides: sideResults,
                    shirt_per_unit,
                    total_print_per_unit,
                    total_per_unit: shirt_per_unit + total_print_per_unit,
                    color_name: selectedColor?.name ?? null,
                    color_hex: selectedColor?.hex_code ?? null,
                });
            } else {
                setPriceBreakdown(null);
            }
        } catch (err) {
            console.error('[CanvasDesign] computePriceBreakdown failed:', err);
        } finally {
            setPriceLoading(false);
        }
    };

    const refreshDisplayPrice = useCallback(async (opts?: { live?: boolean; force?: boolean }) => {
        if (!currentTemplate || !selectedColorId || !selectedSize) {
            setPriceBreakdown(null);
            return;
        }
        const dims = collectPrintDimensionsForPricing();
        const key = JSON.stringify({
            live: Boolean(opts?.live),
            size: selectedSize,
            color: selectedColorId,
            product: currentTemplate.product_id,
            pType: printingType,
            dims,
        });
        if (!opts?.force && key === lastPriceKeyRef.current) return;
        lastPriceKeyRef.current = key;
        await computePriceBreakdown(
            dims,
            currentTemplate.product_id,
            selectedColorId,
            printingType,
            selectedSize,
            Boolean(opts?.live),
        );
    }, [
        collectPrintDimensionsForPricing,
        currentTemplate,
        printingType,
        selectedColorId,
        selectedSize,
    ]);

    // ── Export ────────────────────────────────────────────────────────────────
    const handleExport = async () => {
        if (!currentTemplate || !printZone || !canvasImages.length) return;
        setIsExporting(true);
        setExportedUrl(null);
        try {
            const serialized = canvasImages.map(ci => serializeCanvasImage(ci, printZone));
            const sideKey = currentTemplate.side.toLowerCase();
            const urls = await composePrintFiles(buildComposeSides({ [currentTemplate.side]: serialized }));
            setExportedUrl(urls[sideKey] ?? null);
        } catch (err) {
            console.error('[CanvasDesign] Export failed:', err);
        } finally {
            setIsExporting(false);
        }
    };

    // ── Mockup ────────────────────────────────────────────────────────────────
    const handleMockup = async () => {
        saveCurrentSide();
        setGeneratingMockup(true);
        try {
            const results: { side: string; url: string }[] = [];
            const colorTemplates = templates.filter(t => t.color?.id === selectedColorId && t.mockup_config);
            const sf = lastScaleFactor.current ?? 1;
            for (const tmpl of colorTemplates) {
                const placement = tmpl.mockup_config!.placement;
                const mockupImageUrl = r2ProxyUrl(tmpl.mockup_config!.image_url);
                const mockupBg = await loadMockupBackground(mockupImageUrl);
                const mockupScale = mockupOutputScale(mockupBg.naturalWidth, mockupBg.naturalHeight);
                const images = tmpl.side === currentTemplate?.side
                    ? canvasImages
                    : (sideCanvasImages.current[tmpl.side] ?? []);
                if (!images.length) continue;
                const zone = tmpl.side === currentTemplate?.side
                    ? printZone
                    : (sideZones.current[tmpl.side] ?? zoneFromTemplate(tmpl.print_area_config, sf));
                if (!zone) continue;
                const designDataUrl = capturePrintZoneDataUrl(images, zone, placement, mockupScale);
                if (!designDataUrl) continue;
                const composited = await compositeSingleSide(
                    mockupImageUrl,
                    placement,
                    designDataUrl,
                    mockupBg,
                );
                results.push({ side: tmpl.side, url: composited });
            }
            results.sort((a, b) => {
                const ai = SIDE_ORDER.indexOf(a.side.toLowerCase());
                const bi = SIDE_ORDER.indexOf(b.side.toLowerCase());
                return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
            });
            setMockupUrl(results);
            setShowMockup(true);
            trackStudioPreviewOpened();
        } catch (err) {
            console.error('[CanvasDesign] Mockup failed:', err);
            trackStudioMockupFailed(err instanceof Error ? err.message : 'unknown');
            toast.error(st.mockupFailed);
        } finally {
            setGeneratingMockup(false);
        }
    };

    // ── Save ──────────────────────────────────────────────────────────────────
    type SaveResult = { savedDesignId: string; printFileUrl: string; previewUrl: string; canvasData: object };

    const handleSave = async (): Promise<SaveResult | null> => {
        if (!currentTemplate || !printZone || !stageRef.current) return null;
        let nameForSave = designName.trim();
        if (isUntitledDesignName(designName)) {
            nameForSave = buildAutoDesignName();
            setDesignName(nameForSave);
            setNameError(false);
            trackStudioSaveAutonamed();
            setShouldFocusDesignName(true);
        }
        setIsSaving(true);
        setSaveStatus('idle');
        setSaveError(null);
        const isFirstSave = !designId;
        try {
            const sf = lastScaleFactor.current ?? 1;
            const sides = collectSerializedSides();
            const canvasData = {
                renderer: 'konva',
                version: '3',
                printComposer: 'lanczos-v1',
                stageScaleFactor: sf,
                activeSide: currentTemplate.side,
                sides,
            };
            const hash = MD5(JSON.stringify(canvasData)).toString();

            // Preview
            const previewDataUrl = stageRef.current.toDataURL({ pixelRatio: 0.5 });
            const previewBlob = await fetch(previewDataUrl).then(r => r.blob());
            const colorKey = selectedColorId ?? 'default';
            const previewUrl = await uploadFile(previewBlob, 'preview', `preview_${colorKey}_${Date.now()}.png`);
            const previewMap = JSON.stringify({ [colorKey]: previewUrl });

            // Print files — server LANCZOS compose from original R2 assets
            const composeSides = buildComposeSides(sides);
            let printFileUrl: string | null = null;
            if (Object.keys(composeSides).length > 0) {
                const printFiles = await composePrintFiles(composeSides);
                printFileUrl = JSON.stringify(printFiles);
            }

            const print_dimensions: Record<string, ReturnType<typeof computeSideAabb>> = {};
            for (const [sideName, layers] of Object.entries(sides)) {
                if (!layers.length) continue;
                const aabb = sideAabbForSerializedSide(sideName, layers);
                if (aabb) print_dimensions[sideName.toLowerCase()] = aabb;
            }

            const payload = {
                design_name: nameForSave,
                canvas_data: canvasData,
                preview_image_url: previewMap,
                print_file_url: printFileUrl,
                design_hash: hash,
                available_colors: Array.from(activeColorIds),
                printing_type: printingType,
                base_product_id: currentTemplate.product_id,
                print_dimensions: Object.keys(print_dimensions).length > 0 ? print_dimensions : undefined,
            };

            let savedDesignId = designId ?? '';
            if (designId) {
                await api.put(`/designs/${designId}`, payload);
            } else {
                const { data } = await api.post('/designs', payload);
                if (data?.design?.id) { setDesignId(data.design.id); savedDesignId = data.design.id; }
            }

            setSaveStatus('saved');
            setIsDirty(false);
            if (id) clearDraft(id, savedDesignId || designId);
            resetHistoryStacks();
            setTimeout(() => setSaveStatus('idle'), 2500);
            trackStudioSaveSucceeded(isFirstSave);

            if (currentTemplate && selectedColorId) {
                await refreshDisplayPrice({ live: true, force: true });
            }

            return { savedDesignId, printFileUrl: printFileUrl ?? '', previewUrl, canvasData };
        } catch (err) {
            console.error('[CanvasDesign] Save failed:', err);
            const status = (err as { response?: { status?: number } })?.response?.status;
            const reason = saveErrorReason(err);
            trackStudioSaveFailed(status, reason);
            setSaveError(reason);
            setSaveStatus('error');
            return null;
        } finally {
            setIsSaving(false);
        }
    };

    // ── Add to cart ───────────────────────────────────────────────────────────
    /**
     * lines: quantity per size from the order panel grid (defaults to the single selected size).
     * colorId: colour chosen in the panel (defaults to the canvas colour).
     * Same design + size + colour already in the cart → quantities are merged.
     */
    const handleAddToCart = async (
        navigateToOrder: boolean,
        lines?: { size: string; qty: number; unit?: number }[],
        colorIdOverride?: string | null,
    ): Promise<CartActionResult> => {
        if (!currentTemplate) {
            return { ok: false, reason: 'template' };
        }
        if (isLegacyDtfPrintingType(printingType)) {
            setCartError('dtf');
            return { ok: false, reason: 'dtf' };
        }
        setCartError(null);
        setIsAddingToCart(true);
        try {
            const result = await handleSave();
            if (!result) {
                setCartError('save');
                return { ok: false, reason: 'save' };
            }
            const colorId = colorIdOverride || selectedColorId || '';
            const toAdd = (lines?.length ? lines : [{ size: selectedSize, qty: quantity }]).filter((l) => l.qty > 0);
            for (const line of toAdd) {
                const existing = cartItems.find((ci) =>
                    ci.design_id && ci.design_id === result.savedDesignId && ci.size === line.size && ci.color_id === colorId);
                if (existing) {
                    updateCartItem(existing.id, {
                        quantity: existing.quantity + line.qty,
                        print_file_url: result.printFileUrl,
                        preview_url: result.previewUrl,
                    });
                    continue;
                }
                addToCart({
                    product_id: currentTemplate.product_id,
                    color_id: colorId,
                    size: line.size,
                    quantity: line.qty,
                    ...(line.unit ? { price: line.unit } : {}),
                    design_id: result.savedDesignId || undefined,
                    print_file_url: result.printFileUrl,
                    design_json: result.canvasData,
                    preview_url: result.previewUrl,
                    design_name: designName.trim() || buildAutoDesignName(),
                });
            }
            track('size_grid_added', { total_qty: toAdd.reduce((n, l) => n + l.qty, 0), sizes: toAdd.length });
            trackStudioAddToCart(navigateToOrder);
            if (navigateToOrder) navigate('/checkout');
            return { ok: true };
        } catch (err) {
            console.error('[CanvasDesign] Add to cart failed:', err);
            trackStudioAddToCartFailed(err instanceof Error ? err.message : 'unknown');
            setCartError('cart');
            return { ok: false, reason: 'cart' };
        } finally {
            setIsAddingToCart(false);
        }
    };

    return {
        // Refs (attached to JSX elements by the page)
        stageRef, containerRef, transformerRef, bgNodeRef, printZoneNodeRef, colorPickerRef,
        // Template / color
        templates, currentTemplate, setCurrentTemplate, selectedColorId, currentSides, uniqueColors,
        // Canvas
        bgImage, stageSize, printZone, canvasImages, setCanvasImages,
        selectedId, setSelectedId, liveSizeIn, pxPerInch, displaySizeIn,
        isExporting, exportedUrl,
        // Color picker
        activeColorIds, setActiveColorIds, showColorPicker, setShowColorPicker,
        // Save + pricing
        designName, setDesignName, handleDesignNameChange, isSaving, saveStatus, saveError, nameError, isDirty, markDirty, priceBreakdown, priceLoading, printingType,
        // Sidebar
        showImageLibrary, setShowImageLibrary, showLayerPanel, setShowLayerPanel,
        userUploads, loadingUploads, uploadsError, isUploading,
        deleteImageName, setDeleteImageName, dpiWarningFile, setDpiWarningFile,
        // Actions
        saveCurrentSide, handleSideChange, handleColorSelect, handleColorAdd, handleColorRemove,
        addImageFromUrl, handleSidebarUpload, handleFileChosen, proceedWithUpload, confirmDeleteImage,
        moveLayer, handleExport, handleSave, handleMockup,
        showMockup, setShowMockup, mockupUrl, generatingMockup,
        selectedSize, setSelectedSize, handleSizeSelect, availableSizes, quantity, setQuantity,
        isAddingToCart, handleAddToCart, cartError, setCartError,
        refreshDisplayPrice, priceRefreshSignal, designId, collectPrintDimensionsForPricing,
        shouldFocusDesignName, setShouldFocusDesignName,
        removeCanvasLayer,
        handleStageDragEnd, handleStageTransform, handleStageTransformEnd, applySizeIn,
        undo, redo, canUndo, canRedo,
        reportStudioExit, hasAnyArtwork, discardDraft, flushDraft,
    };
}
