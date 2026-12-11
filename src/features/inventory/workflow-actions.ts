"use server";

import { revalidatePath } from "next/cache";

import {
  inventoryItemCreateSchema,
  inventoryMovementSchema,
  inventoryStockReceiveSchema,
  inventorySupplierCreateSchema,
  inventorySupplierUpdateSchema,
  inventoryTransferSchema,
  purchaseOrderCreateSchema,
  purchaseReceiptSchema,
  purchaseReturnCreateSchema,
  stockLocationCreateSchema,
} from "@/features/inventory/schema";
import type {
  GoodsReceiptRecord,
  InventoryBatch,
  InventoryItem,
  InventoryLocation,
  InventoryMovement,
  InventorySnapshotResult,
  InventorySupplier,
  PurchaseOrderRecord,
  PurchaseReturnRecord,
} from "@/features/inventory/inventory-types";
import type { Json } from "@/types/database";
import type { AuthContext } from "@/server/auth/session";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

function revalidateInventory() {
  revalidatePath("/app/inventory");
  revalidatePath("/app/purchases");
  revalidatePath("/app/suppliers");
}

async function requireAnyPermission(keys: string[]): Promise<AuthContext> {
  let lastError: unknown = new Error(NOT_AUTHORIZED);
  for (const key of keys) {
    try {
      return await requirePermission(key);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function text(value: string | null | undefined, fallback = ""): string {
  return value ?? fallback;
}

export async function getInventorySnapshotAction(): Promise<InventorySnapshotResult> {
  try {
    const context = await requireAnyPermission([
      "inventory:item:read",
      "inventory:supplier:read",
      "inventory:dashboard:read",
    ]);
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const canReadInventory =
      hasPermission(context, "inventory:item:read") ||
      hasPermission(context, "inventory:dashboard:read") ||
      context.role === "hospital_admin";
    const canReadPurchasing =
      hasPermission(context, "inventory:item:read") ||
      hasPermission(context, "inventory:supplier:read") ||
      hasPermission(context, "inventory:dashboard:read") ||
      context.role === "hospital_admin";

    const supabase = await createSupabaseServerClient();
    const [
      hospitalResult,
      itemsResult,
      batchesResult,
      movementsResult,
      locationsResult,
      suppliersResult,
      ledgerResult,
      ordersResult,
      orderLinesResult,
      receiptsResult,
      receiptLinesResult,
      returnsResult,
      returnLinesResult,
      profilesResult,
    ] = await Promise.all([
      supabase.from("hospitals").select("currency").eq("id", hospitalId).maybeSingle(),
      supabase
        .from("items")
        .select("id, sku, name, category, unit, reorder_level, is_active")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("name"),
      supabase
        .from("item_batches")
        .select("id, item_id, batch_no, expiry_date, cost_price_minor, sale_price_minor, received_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("expiry_date"),
      supabase
        .from("stock_movements")
        .select("id, item_id, batch_id, location_id, movement_type, quantity, notes, created_at, created_by")
        .eq("hospital_id", hospitalId)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("stock_locations")
        .select("id, name, type")
        .eq("hospital_id", hospitalId)
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("name"),
      supabase
        .from("suppliers")
        .select("id, supplier_code, name, contact_name, contact_email, contact_phone, address, payment_terms, is_active, version")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("name"),
      supabase
        .from("supplier_ledger")
        .select("supplier_id, amount_minor")
        .eq("hospital_id", hospitalId),
      supabase
        .from("purchase_orders")
        .select("id, supplier_id, po_no, status, total_minor, currency, notes, created_at, created_by")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("po_lines")
        .select("id, purchase_order_id, item_id, description, quantity, unit_price_minor, line_total_minor, received_quantity")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null),
      supabase
        .from("goods_receipts")
        .select("id, purchase_order_id, receipt_no, received_at, received_by, notes")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("received_at", { ascending: false })
        .limit(200),
      supabase
        .from("grn_lines")
        .select("goods_receipt_id, quantity")
        .eq("hospital_id", hospitalId),
      supabase
        .from("purchase_returns")
        .select("id, purchase_order_id, return_no, status, reason, amount_minor, currency, created_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("purchase_return_lines")
        .select("id, purchase_return_id, item_id, batch_id, quantity, unit_cost_minor, line_total_minor")
        .eq("hospital_id", hospitalId),
      supabase
        .from("profiles")
        .select("user_id, full_name")
        .eq("hospital_id", hospitalId),
    ]);

    if (canReadInventory && itemsResult.error) {
      return { ok: false, error: "Could not load inventory items." };
    }
    if (canReadPurchasing && suppliersResult.error) {
      return { ok: false, error: "Could not load suppliers." };
    }
    if (canReadPurchasing && ordersResult.error) {
      return { ok: false, error: "Could not load purchase orders." };
    }

    const itemRows = itemsResult.error ? [] : (itemsResult.data ?? []);
    const batchRows = batchesResult.error ? [] : (batchesResult.data ?? []);
    const movementRows = movementsResult.error ? [] : (movementsResult.data ?? []);
    const locationRows = locationsResult.error ? [] : (locationsResult.data ?? []);
    const supplierRows = suppliersResult.error ? [] : (suppliersResult.data ?? []);
    const ledgerRows = ledgerResult.error ? [] : (ledgerResult.data ?? []);
    const orderRows = ordersResult.error ? [] : (ordersResult.data ?? []);
    const orderLineRows = orderLinesResult.error ? [] : (orderLinesResult.data ?? []);
    const receiptRows = receiptsResult.error ? [] : (receiptsResult.data ?? []);
    const receiptLineRows = receiptLinesResult.error ? [] : (receiptLinesResult.data ?? []);
    const returnRows = returnsResult.error ? [] : (returnsResult.data ?? []);
    const returnLineRows = returnLinesResult.error ? [] : (returnLinesResult.data ?? []);
    const profileRows = profilesResult.error ? [] : (profilesResult.data ?? []);

    const itemNameById = new Map(itemRows.map((row) => [row.id, row.name]));
    const batchById = new Map(batchRows.map((row) => [row.id, row]));
    const locationNameById = new Map(locationRows.map((row) => [row.id, row.name]));
    const supplierNameById = new Map(supplierRows.map((row) => [row.id, row.name]));
    const profileNameById = new Map(
      profileRows.map((row) => [row.user_id, text(row.full_name, "Staff")]),
    );
    const poNoById = new Map(orderRows.map((row) => [row.id, row.po_no]));

    const batchStock = new Map<string, number>();
    for (const movement of movementRows) {
      if (!movement.batch_id) continue;
      batchStock.set(
        movement.batch_id,
        (batchStock.get(movement.batch_id) ?? 0) + movement.quantity,
      );
    }

    const batchesByItem = new Map<string, InventoryBatch[]>();
    for (const batch of batchRows) {
      const quantity = batchStock.get(batch.id) ?? 0;
      const entry: InventoryBatch = {
        id: batch.id,
        batchNo: batch.batch_no,
        expiryDate: batch.expiry_date,
        quantity,
        costPriceMinor: batch.cost_price_minor,
        salePriceMinor: batch.sale_price_minor,
        receivedAt: batch.received_at,
      };
      const existing = batchesByItem.get(batch.item_id) ?? [];
      existing.push(entry);
      batchesByItem.set(batch.item_id, existing);
    }

    const currency = hospitalResult.data?.currency ?? "AFN";
    const items: InventoryItem[] = itemRows.map((item) => {
      const batches = batchesByItem.get(item.id) ?? [];
      const stock = batches.reduce((sum, batch) => sum + batch.quantity, 0);
      const valueMinor = batches.reduce(
        (sum, batch) => sum + batch.quantity * batch.costPriceMinor,
        0,
      );
      const latest = batches.reduce<InventoryBatch | null>(
        (current, batch) =>
          current === null || new Date(batch.receivedAt) > new Date(current.receivedAt)
            ? batch
            : current,
        null,
      );
      const reorderLevel = item.reorder_level ?? 0;
      return {
        id: item.id,
        sku: item.sku,
        name: item.name,
        category: text(item.category),
        unit: item.unit,
        reorderLevel,
        stock,
        valueMinor,
        costPriceMinor: latest?.costPriceMinor ?? 0,
        salePriceMinor: latest?.salePriceMinor ?? 0,
        currency,
        lowStock: reorderLevel > 0 && stock <= reorderLevel,
        batches,
      };
    });

    const locations: InventoryLocation[] = locationRows.map((location) => ({
      id: location.id,
      name: location.name,
      type: location.type,
    }));

    const movements: InventoryMovement[] = movementRows.map((movement) => ({
      id: movement.id,
      itemId: movement.item_id,
      itemName: itemNameById.get(movement.item_id) ?? "Item",
      batchNo: movement.batch_id ? text(batchById.get(movement.batch_id)?.batch_no) : "",
      locationName: movement.location_id ? text(locationNameById.get(movement.location_id)) : "",
      movementType: movement.movement_type,
      quantity: movement.quantity,
      notes: text(movement.notes),
      createdAt: movement.created_at,
      actorName: movement.created_by
        ? text(profileNameById.get(movement.created_by), "Staff")
        : "System",
    }));

    const balanceBySupplier = new Map<string, number>();
    for (const entry of ledgerRows) {
      balanceBySupplier.set(
        entry.supplier_id,
        (balanceBySupplier.get(entry.supplier_id) ?? 0) + entry.amount_minor,
      );
    }

    const suppliers: InventorySupplier[] = supplierRows.map((supplier) => ({
      id: supplier.id,
      code: supplier.supplier_code,
      name: supplier.name,
      contactName: text(supplier.contact_name),
      contactEmail: text(supplier.contact_email),
      contactPhone: text(supplier.contact_phone),
      address: text(supplier.address),
      paymentTerms: text(supplier.payment_terms, "net30"),
      isActive: supplier.is_active,
      version: supplier.version,
      balanceMinor: balanceBySupplier.get(supplier.id) ?? 0,
    }));

    const linesByOrder = new Map<string, PurchaseOrderRecord["lines"]>();
    for (const line of orderLineRows) {
      const existing = linesByOrder.get(line.purchase_order_id) ?? [];
      existing.push({
        id: line.id,
        itemId: line.item_id,
        description: line.description,
        quantity: line.quantity,
        unitPriceMinor: line.unit_price_minor,
        lineTotalMinor: line.line_total_minor,
        receivedQuantity: line.received_quantity,
      });
      linesByOrder.set(line.purchase_order_id, existing);
    }

    const purchaseOrders: PurchaseOrderRecord[] = orderRows.map((order) => ({
      id: order.id,
      poNo: order.po_no,
      status: order.status,
      supplierId: order.supplier_id,
      supplierName: text(supplierNameById.get(order.supplier_id), "Supplier"),
      currency: order.currency,
      totalMinor: order.total_minor,
      notes: text(order.notes),
      createdAt: order.created_at,
      createdBy: text(order.created_by),
      createdByName: order.created_by
        ? text(profileNameById.get(order.created_by), "Staff")
        : "System",
      lines: linesByOrder.get(order.id) ?? [],
    }));

    const receiptLineCount = new Map<string, number>();
    for (const line of receiptLineRows) {
      receiptLineCount.set(
        line.goods_receipt_id,
        (receiptLineCount.get(line.goods_receipt_id) ?? 0) + 1,
      );
    }

    const receipts: GoodsReceiptRecord[] = receiptRows.map((receipt) => {
      const order = orderRows.find((row) => row.id === receipt.purchase_order_id);
      return {
        id: receipt.id,
        receiptNo: receipt.receipt_no,
        purchaseOrderId: receipt.purchase_order_id,
        poNo: text(order?.po_no, "PO"),
        supplierName: order ? text(supplierNameById.get(order.supplier_id), "Supplier") : "Supplier",
        currency: order?.currency ?? currency,
        receivedAt: receipt.received_at,
        receivedByName: text(profileNameById.get(receipt.received_by), "Staff"),
        notes: text(receipt.notes),
        lineCount: receiptLineCount.get(receipt.id) ?? 0,
      };
    });

    const returnLinesByReturn = new Map<string, PurchaseReturnRecord["lines"]>();
    for (const line of returnLineRows) {
      const batch = batchById.get(line.batch_id);
      const existing = returnLinesByReturn.get(line.purchase_return_id) ?? [];
      existing.push({
        id: line.id,
        itemId: line.item_id,
        itemName: text(itemNameById.get(line.item_id), "Item"),
        batchNo: text(batch?.batch_no),
        quantity: line.quantity,
        unitCostMinor: line.unit_cost_minor,
        lineTotalMinor: line.line_total_minor,
      });
      returnLinesByReturn.set(line.purchase_return_id, existing);
    }

    const returns: PurchaseReturnRecord[] = returnRows.map((entry) => ({
      id: entry.id,
      returnNo: entry.return_no,
      purchaseOrderId: entry.purchase_order_id ?? "",
      poNo: entry.purchase_order_id ? text(poNoById.get(entry.purchase_order_id), "PO") : "â€”",
      supplierName: (() => {
        const order = orderRows.find((row) => row.id === entry.purchase_order_id);
        return order ? text(supplierNameById.get(order.supplier_id), "Supplier") : "Supplier";
      })(),
      status: entry.status,
      reason: entry.reason,
      amountMinor: entry.amount_minor,
      currency: entry.currency,
      createdAt: entry.created_at,
      lines: returnLinesByReturn.get(entry.id) ?? [],
    }));

    const stockUnits = items.reduce((sum, item) => sum + item.stock, 0);
    const stockValueMinor = items.reduce((sum, item) => sum + item.valueMinor, 0);

    return {
      ok: true,
      snapshot: {
        currency,
        items,
        locations,
        movements,
        suppliers,
        purchaseOrders,
        receipts,
        returns,
        stats: {
          totalItems: items.length,
          stockUnits,
          stockValueMinor,
          lowStock: items.filter((item) => item.lowStock).length,
          openPurchaseOrders: purchaseOrders.filter((order) =>
            ["draft", "pending_approval", "sent", "approved", "partially_received"].includes(
              order.status,
            ),
          ).length,
          pendingReceipts: purchaseOrders.filter((order) =>
            ["approved", "partially_received"].includes(order.status),
          ).length,
          pendingReturns: returns.filter((entry) =>
            ["draft", "submitted", "approved"].includes(entry.status),
          ).length,
        },
        capabilities: {
          canManageItems: hasPermission(context, "inventory:item:manage"),
          canMoveStock:
            hasPermission(context, "inventory:stock:in") ||
            hasPermission(context, "inventory:stock:out") ||
            hasPermission(context, "inventory:stock:transfer") ||
            hasPermission(context, "inventory:stock:adjust"),
          canReadPurchasing,
          canManagePurchasing:
            hasPermission(context, "inventory:po:create") ||
            hasPermission(context, "inventory:grn:create") ||
            hasPermission(context, "inventory:return:create") ||
            hasPermission(context, "inventory:requisition:create"),
          canApprovePurchasing:
            hasPermission(context, "inventory:po:approve") ||
            hasPermission(context, "inventory:return:approve") ||
            hasPermission(context, "inventory:requisition:approve") ||
            hasPermission(context, "inventory:po:cancel"),
          canReadInventory,
        },
      },
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createInventoryItemAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:item:manage"]);
    const parsed = inventoryItemCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the item details." };
    }

    const sku =
      parsed.data.sku ||
      `INV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_inventory_item", {
      p_sku: sku,
      p_name: parsed.data.name,
      p_category: parsed.data.category ?? "",
      p_unit: parsed.data.unit,
      p_reorder_level: parsed.data.reorderLevel,
      p_description: parsed.data.description ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not create the item." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createStockLocationAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requireAnyPermission(["inventory:item:manage"]);
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = stockLocationCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the location details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("stock_locations").insert({
      hospital_id: context.hospitalId,
      name: parsed.data.name,
      type: parsed.data.type,
    });
    if (error) return { ok: false, error: error.message || "Could not create the location." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function receiveInventoryStockAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:stock:in"]);
    const parsed = inventoryStockReceiveSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the receipt details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("receive_inventory_stock", {
      p_item_id: parsed.data.itemId,
      p_batch_no: parsed.data.batchNo,
      p_expiry_date: parsed.data.expiryDate,
      p_quantity: parsed.data.quantity,
      p_cost_price_minor: parsed.data.costPriceMinor,
      p_sale_price_minor: parsed.data.salePriceMinor,
      p_currency: parsed.data.currency,
      p_location_id: parsed.data.locationId,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not receive stock." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function recordInventoryMovementAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission([
      "inventory:stock:in",
      "inventory:stock:out",
      "inventory:stock:adjust",
    ]);
    const parsed = inventoryMovementSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the movement details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("record_inventory_movement", {
      p_item_id: parsed.data.itemId,
      p_batch_id: parsed.data.batchId,
      p_location_id: parsed.data.locationId,
      p_movement_type: parsed.data.movementType,
      p_quantity: parsed.data.quantity,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not record the stock movement." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function transferInventoryStockAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:stock:transfer"]);
    const parsed = inventoryTransferSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the transfer details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("transfer_inventory_stock", {
      p_item_id: parsed.data.itemId,
      p_batch_id: parsed.data.batchId,
      p_from_location_id: parsed.data.fromLocationId,
      p_to_location_id: parsed.data.toLocationId,
      p_quantity: parsed.data.quantity,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not transfer stock." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createInventorySupplierAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requireAnyPermission(["inventory:supplier:manage"]);
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = inventorySupplierCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the supplier details." };
    }

    const supabase = await createSupabaseServerClient();
    const code = `SUP-${Date.now().toString(36).toUpperCase()}`;
    const { error } = await supabase.from("suppliers").insert({
      hospital_id: context.hospitalId,
      supplier_code: code,
      name: parsed.data.name,
      contact_name: parsed.data.contactName,
      contact_email: parsed.data.contactEmail || null,
      contact_phone: parsed.data.contactPhone,
      address: parsed.data.address,
      payment_terms: parsed.data.paymentTerms,
      is_active: parsed.data.isActive,
    });

    if (error) return { ok: false, error: error.message || "Could not create the supplier." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function updateInventorySupplierAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requireAnyPermission(["inventory:supplier:manage"]);
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = inventorySupplierUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the supplier details." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("suppliers")
      .update({
        name: parsed.data.name,
        contact_name: parsed.data.contactName,
        contact_email: parsed.data.contactEmail || null,
        contact_phone: parsed.data.contactPhone,
        address: parsed.data.address,
        payment_terms: parsed.data.paymentTerms,
        is_active: parsed.data.isActive,
      })
      .eq("id", parsed.data.id)
      .eq("hospital_id", context.hospitalId)
      .eq("version", parsed.data.version)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, error: error.message || "Could not save the supplier." };
    if (!data) {
      return { ok: false, error: "This supplier changed elsewhere. Reload and try again." };
    }
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createPurchaseOrderAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:po:create"]);
    const parsed = purchaseOrderCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the purchase order details." };
    }

    const lines = parsed.data.lines.map((line) => ({
      item_id: line.itemId ?? null,
      description: line.description,
      quantity: line.quantity,
      unit_price_minor: line.unitPriceMinor,
    }));

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_purchase_order", {
      p_supplier_id: parsed.data.supplierId,
      p_lines: lines as unknown as Json,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not create the purchase order." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function approvePurchaseOrderAction(purchaseOrderId: string): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:po:approve"]);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("approve_purchase_order", {
      p_purchase_order_id: purchaseOrderId,
    });
    if (error) return { ok: false, error: error.message || "Could not approve the purchase order." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function cancelPurchaseOrderAction(
  purchaseOrderId: string,
  reason: string,
): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:po:cancel"]);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("cancel_purchase_order", {
      p_purchase_order_id: purchaseOrderId,
      p_reason: reason,
    });
    if (error) return { ok: false, error: error.message || "Could not cancel the purchase order." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function receivePurchaseOrderAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:grn:create"]);
    const parsed = purchaseReceiptSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the receipt details." };
    }

    const lines = parsed.data.lines.map((line) => ({
      po_line_id: line.poLineId,
      quantity: line.quantity,
      batch_no: line.batchNo,
      expiry_date: line.expiryDate,
      unit_cost_minor: line.unitCostMinor,
    }));

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("receive_purchase_order", {
      p_purchase_order_id: parsed.data.purchaseOrderId,
      p_lines: lines as unknown as Json,
      p_location_id: parsed.data.locationId ?? undefined,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not receive the purchase order." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createPurchaseReturnAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:return:create"]);
    const parsed = purchaseReturnCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the return details." };
    }

    const lines = parsed.data.lines.map((line) => ({
      po_line_id: line.poLineId ?? null,
      item_id: line.itemId,
      batch_id: line.batchId,
      quantity: line.quantity,
      unit_cost_minor: line.unitCostMinor,
    }));

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_purchase_return", {
      p_purchase_order_id: parsed.data.purchaseOrderId,
      p_goods_receipt_id: (parsed.data.goodsReceiptId ?? null) as unknown as string,
      p_reason: parsed.data.reason,
      p_lines: lines as unknown as Json,
    });

    if (error) return { ok: false, error: error.message || "Could not create the return." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function approvePurchaseReturnAction(purchaseReturnId: string): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:return:approve"]);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("approve_purchase_return", {
      p_purchase_return_id: purchaseReturnId,
    });
    if (error) return { ok: false, error: error.message || "Could not approve the return." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function completePurchaseReturnAction(purchaseReturnId: string): Promise<ActionResult> {
  try {
    await requireAnyPermission(["inventory:return:approve"]);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("complete_purchase_return", {
      p_purchase_return_id: purchaseReturnId,
    });
    if (error) return { ok: false, error: error.message || "Could not complete the return." };
    revalidateInventory();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
