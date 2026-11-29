"""
Print queue: list paid-but-unsent orders and export all their print files as one ZIP.

Per line (and side): raw 300 DPI print PNG, annotated measurement sheet, mockup, CMYK TIFF
(reuses annotate_service.prepare_order_item_print). Per order: packing slip HTML.
Plus manifest.csv. Optionally moves fully exported orders to "printing".
"""
from __future__ import annotations

import csv
import re
import shutil
import tempfile
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Callable
from zoneinfo import ZoneInfo

from . import annotate_service
from . import orders as orders_svc
from .db import get_db

PAID_UNSENT = "paid_processing"
BKK = ZoneInfo("Asia/Bangkok")
JOB_TTL_SEC = 3600

_jobs: dict[str, dict] = {}
_lock = threading.Lock()


def _slug(value: str, max_len: int = 40) -> str:
    value = re.sub(r"[^\w@.\-]+", "-", value or "", flags=re.UNICODE).strip("-.")
    return (value or "x")[:max_len]


def _inches(value) -> str:
    try:
        return f"{float(value):.2f}"
    except (TypeError, ValueError):
        return ""


def list_queue(status: str = PAID_UNSENT) -> list[dict]:
    """Orders with this status (oldest paid first) and their lines, ready for the queue page."""
    rows = (
        get_db().table("orders")
        .select("id, user_id, total_amount, status, created_at, paid_at")
        .eq("status", status)
        .execute().data or []
    )
    rows.sort(key=lambda o: o.get("paid_at") or o.get("created_at") or "")
    colors = orders_svc.color_names()
    out = []
    for o in rows:
        items = orders_svc.get_order_items(o["id"])
        lines = []
        for it in items:
            design = it.get("user_design") or {}
            sides = orders_svc.parse_print_file_url(it.get("print_file_url")) or \
                orders_svc.parse_print_file_url(design.get("print_file_url"))
            recipient = it.get("gift_recipient") or {}
            lines.append({
                "id": it["id"],
                "design_name": design.get("design_name") or "Design",
                "preview": orders_svc.first_preview_url(design.get("preview_image_url")),
                "color": colors.get(it.get("color"), it.get("color") or "?"),
                "size": it.get("size") or "?",
                "qty": it.get("quantity") or 0,
                "sides": sorted(sides.keys()),
                "missing_print": not sides or not design.get("base_product_id"),
                "is_gift": bool(it.get("is_gift")),
                "gift_recipient": recipient.get("full_name"),
            })
        out.append({
            **o,
            "paid": (o.get("paid_at") or o.get("created_at") or "")[:16].replace("T", " "),
            "email": orders_svc.get_profile_email(o.get("user_id")),
            "lines": lines,
            "shirts": sum(line["qty"] for line in lines),
        })
    return out


def _cleanup() -> None:
    now = time.time()
    with _lock:
        for jid in [j for j, meta in _jobs.items() if not meta["running"] and now - meta["created"] > JOB_TTL_SEC]:
            meta = _jobs.pop(jid)
            shutil.rmtree(meta["root"], ignore_errors=True)


def job_status(job_id: str) -> dict | None:
    with _lock:
        job = _jobs.get(job_id)
        return None if job is None else {k: v for k, v in job.items() if k not in ("root", "zip_path")}


def job_zip(job_id: str) -> Path | None:
    with _lock:
        job = _jobs.get(job_id)
    return Path(job["zip_path"]) if job and job.get("zip_path") else None


def start_export(order_ids: list[str], mark_printing: bool, status: str,
                 render_slip: Callable[[str], str]) -> str:
    """Start a background export. Only one export runs at a time."""
    _cleanup()
    with _lock:
        if any(j["running"] for j in _jobs.values()):
            raise RuntimeError("An export is already running — wait for it to finish.")
        job_id = uuid.uuid4().hex[:12]
        root = Path(tempfile.mkdtemp(prefix=f"ops_export_{job_id}_"))
        _jobs[job_id] = {
            "id": job_id, "running": True, "created": time.time(), "root": str(root),
            "done": 0, "total": 0, "current": "", "errors": [], "marked": [], "zip_path": None,
            "zip_name": None, "finished": False,
        }
    args = (job_id, order_ids, mark_printing and status == PAID_UNSENT, status, render_slip)
    threading.Thread(target=_run, args=args, daemon=True).start()
    return job_id


def _update(job_id: str, **changes) -> None:
    with _lock:
        _jobs[job_id].update(changes)


def _run(job_id: str, order_ids: list[str], mark_printing: bool, status: str,
         render_slip: Callable[[str], str]) -> None:
    root = Path(_jobs[job_id]["root"])
    stamp = datetime.now(BKK).strftime("%Y-%m-%d_%H%M")
    base = root / f"PimSuea-print-{stamp}"
    base.mkdir(parents=True)
    wanted = set(order_ids)
    orders = [o for o in list_queue(status) if o["id"] in wanted]
    _update(job_id, total=sum(len(o["lines"]) for o in orders))
    manifest: list[dict] = []
    errors: list[str] = []

    try:
        for order in orders:
            folder = base / _slug(f"{order['paid'][:10]}_{order['id'][:8]}_{order.get('email') or 'customer'}", 80)
            folder.mkdir(parents=True, exist_ok=True)
            try:
                (folder / "packing-slip.html").write_text(render_slip(order["id"]), encoding="utf-8")
            except Exception as exc:  # slip is helpful, not essential
                errors.append(f"{order['id'][:8]} packing slip: {exc}")

            order_ok = True
            for idx, line in enumerate(order["lines"], start=1):
                label = f"{order['id'][:8]} · {line['design_name']} {line['size']}×{line['qty']}"
                _update(job_id, current=label)
                line_dir = folder / _slug(f"{idx:02d}_{line['design_name']}_{line['color']}_{line['size']}-x{line['qty']}", 90)
                base_row = {
                    "order_id": order["id"], "paid": order["paid"], "customer": order.get("email") or "",
                    "design": line["design_name"], "color": line["color"], "size": line["size"], "qty": line["qty"],
                    "gift_recipient": line["gift_recipient"] or "", "folder": f"{folder.name}/{line_dir.name}",
                }
                result = None
                try:
                    if line["missing_print"]:
                        raise ValueError("No print file / product linked to this line")
                    result = annotate_service.prepare_order_item_print(order["id"], line["id"])
                    line_dir.mkdir(parents=True, exist_ok=True)
                    for f in result["files"]:
                        shutil.copy2(f["path"], line_dir / f["name"])
                    for m in result["measurements"]:
                        manifest.append({**base_row, "side": m.get("side", ""), "tier": m.get("tier", ""),
                                         "width_in": _inches(m.get("elem_w_in")), "height_in": _inches(m.get("elem_h_in")),
                                         "status": "ok"})
                except Exception as exc:
                    order_ok = False
                    errors.append(f"{label}: {exc}")
                    manifest.append({**base_row, "side": "", "tier": "", "width_in": "", "height_in": "",
                                     "status": f"error: {exc}"})
                finally:
                    if result and result.get("work_dir"):
                        shutil.rmtree(result["work_dir"], ignore_errors=True)
                    with _lock:
                        _jobs[job_id]["done"] += 1
                        _jobs[job_id]["errors"] = list(errors)

            if order_ok and mark_printing:
                current = orders_svc.get_order(order["id"]) or {}
                if current.get("status") == PAID_UNSENT:  # re-check right before writing
                    orders_svc.update_order_status(order["id"], "printing")
                    with _lock:
                        _jobs[job_id]["marked"].append(order["id"])

        fields = ["order_id", "paid", "customer", "design", "color", "size", "qty", "gift_recipient",
                  "side", "tier", "width_in", "height_in", "folder", "status"]
        with open(base / "manifest.csv", "w", newline="", encoding="utf-8-sig") as fh:
            writer = csv.DictWriter(fh, fieldnames=fields)
            writer.writeheader()
            writer.writerows(manifest)
        zip_path = shutil.make_archive(str(root / base.name), "zip", root_dir=root, base_dir=base.name)
        shutil.rmtree(base, ignore_errors=True)
        _update(job_id, zip_path=zip_path, zip_name=Path(zip_path).name, current="")
    except Exception as exc:
        errors.append(f"Export failed: {exc}")
    finally:
        _update(job_id, running=False, finished=True, errors=list(errors))
