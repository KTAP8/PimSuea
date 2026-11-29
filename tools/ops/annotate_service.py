from __future__ import annotations

import shutil
import sys
import tempfile
import uuid
from pathlib import Path

_tools_dir = Path(__file__).resolve().parent.parent
if str(_tools_dir) not in sys.path:
    sys.path.insert(0, str(_tools_dir))

import catalog_mockups as catalog_mockups

from . import orders as orders_svc
from . import r2 as r2mod


def label_color_for(shirt_color_name: str) -> str:
    """Annotation label colour: black on white shirts, red on any other colour (readable on the mockup)."""
    return "black" if (shirt_color_name or "").strip().lower() == "white" else "red"


def prepare_order_item_print(
    order_id: str,
    item_id: str,
    *,
    show_tag: bool = False,
    text_color: str = "auto",
) -> dict:
    """Download print files + mockups from R2/URLs, run Tip annotate, return output paths."""
    import sys
    tools_dir = Path(__file__).resolve().parent.parent
    if str(tools_dir) not in sys.path:
        sys.path.insert(0, str(tools_dir))
    import Tip_annotate as tip

    items = orders_svc.get_order_items(order_id)
    item = next((i for i in items if i["id"] == item_id), None)
    if not item:
        raise ValueError("Order item not found")

    if text_color not in ("black", "red"):
        text_color = label_color_for(orders_svc.color_names().get(item.get("color"), item.get("color") or ""))

    design = item.get("user_design") or {}
    product_id = design.get("base_product_id")
    if not product_id:
        raise ValueError("Order item has no linked product design")

    print_map = orders_svc.parse_print_file_url(item.get("print_file_url"))
    if not print_map:
        print_map = orders_svc.parse_print_file_url(design.get("print_file_url"))

    if not print_map:
        raise ValueError("No print files found for this order item")

    work_dir = Path(tempfile.mkdtemp(prefix=f"ops_print_{order_id}_"))
    sides = []

    try:
        for side, print_url in print_map.items():
            resolved = catalog_mockups.resolve_side_mockup(
                product_id, item.get("color", ""), side,
            )
            mockup_url = resolved["mockup_url"]
            placement = resolved["placement"]

            print_data = r2mod.download_url(print_url)
            print_path = work_dir / f"{side}_print.png"
            print_path.write_bytes(print_data)

            mockup_path = work_dir / f"{side}_mockup{Path(mockup_url).suffix or '.jpg'}"
            catalog_mockups.download_mockup_file(mockup_url, mockup_path)

            sides.append({
                "input": str(print_path),
                "mockup": str(mockup_path),
                "side": side,
                "show_tag": show_tag and side == "front",
                "text_color": text_color,
                "placement": placement,
            })

        combined_out = work_dir / "combined.png" if len(sides) >= 2 else None
        batch = tip.run_batch_entries(sides, combined_out)

        files = []
        for side_result in batch["sides"]:
            side = side_result["side"]
            for key, label, preview in [
                ("annotated", f"{side.title()} annotated", True),
                ("mockup", f"{side.title()} mockup", True),
                ("cmyk", f"{side.title()} CMYK", False),
            ]:
                path = side_result.get(key)
                if path:
                    p = Path(path)
                    dest = work_dir / p.name
                    if p.resolve() != dest.resolve() and p.exists():
                        shutil.copy2(p, dest)
                    files.append({
                        "name": dest.name,
                        "label": label,
                        "path": str(dest),
                        "preview": preview,
                    })

        # Raw 300 DPI print files (as downloaded from R2) — what the printer actually prints.
        for entry in sides:
            raw = Path(entry["input"])
            if raw.exists():
                files.append({
                    "name": raw.name,
                    "label": f"{entry['side'].title()} print (300 DPI)",
                    "path": str(raw),
                    "preview": False,
                })

        if batch.get("combined"):
            comb = Path(batch["combined"])
            dest = work_dir / "combined.png"
            if comb.exists():
                if comb.resolve() != dest.resolve():
                    shutil.copy2(comb, dest)
                files.append({
                    "name": "combined.png",
                    "label": "Combined",
                    "path": str(dest),
                    "preview": True,
                })

        session_id = uuid.uuid4().hex
        return {
            "session_id": session_id,
            "work_dir": str(work_dir),
            "files": files,
            "measurements": [{"side": s["side"], **(s.get("measurements") or {})} for s in batch["sides"]],
            "sides_processed": [s["side"] for s in sides],
        }
    except Exception:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise
