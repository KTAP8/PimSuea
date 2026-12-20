import { useState, type Dispatch, type SetStateAction } from "react";
import { updateOrder } from "@/services/api";
import { validateAddressField } from "@/lib/addressValidation";
import { normalizeThaiPhone } from "@/lib/thaiPhone";
import { useLanguage } from "@/i18n/LanguageContext";
import type { Order } from "@/types/api";

export type OrderNotification = { type: 'success' | 'error'; title: string; message: string };

type Params = {
  selectedOrder: Order | null;
  setSelectedOrder: Dispatch<SetStateAction<Order | null>>;
  setOrders: Dispatch<SetStateAction<Order[]>>;
  setNotification: Dispatch<SetStateAction<OrderNotification | null>>;
};

/** Editing the shipping address of an existing order. */
export function useOrderAddressEdit({ selectedOrder, setSelectedOrder, setOrders, setNotification }: Params) {
  const { t, lang } = useLanguage();
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const handleEditClick = () => {
    if (selectedOrder?.shipping_address) {
      setEditForm(selectedOrder.shipping_address);
      setIsEditingAddress(true);
    }
  };

  const handleSaveAddress = async () => {
    if (!selectedOrder) return;
    setNotification(null);
    const phone = normalizeThaiPhone(editForm.phone);
    if (!phone) {
      const message = validateAddressField('phone', editForm.phone ?? '', lang) ?? t.orders.addressSaveFailed;
      setNotification({ type: 'error', title: t.common.error, message });
      return;
    }
    const shipping_address = { ...editForm, phone };
    setSaving(true);
    try {
      await updateOrder(selectedOrder.id, { shipping_address });
      const updatedOrder = { ...selectedOrder, shipping_address };
      setSelectedOrder(updatedOrder);
      setOrders(prev => prev.map(ord => ord.id === selectedOrder.id ? updatedOrder : ord));
      setIsEditingAddress(false);
      setNotification({ type: 'success', title: t.orders.success, message: t.orders.addressSaved });
    } catch (err) {
      console.error("Failed to update address:", err);
      setNotification({ type: 'error', title: t.common.error, message: t.orders.addressSaveFailed });
    } finally {
      setSaving(false);
    }
  };

  return { isEditingAddress, setIsEditingAddress, editForm, setEditForm, saving, handleEditClick, handleSaveAddress };
}
