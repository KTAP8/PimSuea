from __future__ import annotations

from flask import (
    Blueprint, current_app, flash, jsonify, redirect, render_template, request, send_file, url_for,
)

from . import orders as orders_svc
from . import print_queue
from .config import ORDER_STATUSES

bp = Blueprint("print_queue", __name__, url_prefix="/print-queue")


@bp.get("")
def queue():
    status = request.args.get("status") or print_queue.PAID_UNSENT
    if status not in ORDER_STATUSES:
        status = print_queue.PAID_UNSENT
    job_id = request.args.get("job")
    return render_template(
        "print_queue.html",
        orders=print_queue.list_queue(status),
        status=status,
        is_paid_queue=status == print_queue.PAID_UNSENT,
        job=print_queue.job_status(job_id) if job_id else None,
    )


@bp.post("/export")
def export():
    status = request.form.get("status") or print_queue.PAID_UNSENT
    order_ids = request.form.getlist("order_ids")
    if not order_ids:
        flash("Select at least one order.", "error")
        return redirect(url_for("print_queue.queue", status=status))

    app = current_app._get_current_object()

    def render_slip(order_id: str) -> str:
        # Same template + data as the /orders/<id>/packing-slip page, rendered off-request.
        with app.test_request_context():
            order = orders_svc.get_order(order_id) or {}
            return render_template(
                "packing_slip.html",
                order=order,
                packing_groups=orders_svc.get_packing_data(order_id),
                buyer_address=order.get("shipping_address") or {},
                customer_email=orders_svc.get_profile_email(order.get("user_id")),
            )

    try:
        job_id = print_queue.start_export(order_ids, request.form.get("mark_printing") == "on", status, render_slip)
    except RuntimeError as exc:
        flash(str(exc), "error")
        return redirect(url_for("print_queue.queue", status=status))
    return redirect(url_for("print_queue.queue", status=status, job=job_id))


@bp.get("/status/<job_id>")
def status(job_id: str):
    job = print_queue.job_status(job_id)
    if not job:
        return jsonify({"error": "unknown job"}), 404
    return jsonify(job)


@bp.get("/download/<job_id>")
def download(job_id: str):
    path = print_queue.job_zip(job_id)
    if not path or not path.is_file():
        return "Export not ready or expired", 404
    return send_file(path, mimetype="application/zip", as_attachment=True, download_name=path.name)
