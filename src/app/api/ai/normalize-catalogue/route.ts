import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import { sendSlackAlert } from "@/lib/slack";

function resolveFallbackProductImage(category: string, title: string): string {
  const hay = `${category} ${title}`.toLowerCase();
  if (/(coat|jacket|wool|outerwear|apparel|fashion|knit|dress|shirt|blazer)/.test(hay)) {
    return "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80";
  }
  if (/(watch|jewel|bag|leather|accessory|wallet|sunglass)/.test(hay)) {
    return "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80";
  }
  if (/(electronic|printer|monitor|audio|headphone|laptop|usb|tech|smart)/.test(hay)) {
    return "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80";
  }
  if (/(home|kitchen|living|coffee|lamp|decor|furniture|ceramic)/.test(hay)) {
    return "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=80";
  }
  return "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80";
}

function resolveDashscopeUrl() {
  const raw = (process.env.DASHSCOPE_BASE_URL || "https://dashscope-intl.aliyuncs.com/compatible-mode/v1").trim().replace(/\/+$/, "");
  if (raw.endsWith("/compatible-mode/v1")) return raw;
  if (raw.includes("/compatible-mode")) return raw.replace(/\/compatible-mode.*$/, "/compatible-mode/v1");
  return `${raw}/compatible-mode/v1`;
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const body = await req.json();
    const {
      rawText,
      erpSource = "Alibaba Qwen Catalogue Import",
      originWarehouse = "UK Regional Hub",
      logisticsPartner = "Shippo Multi-Carrier",
      autoInsert = false,
      wholesalerId: bodyWholesalerId,
    } = body;

    if (!rawText || typeof rawText !== "string" || rawText.trim().length < 5) {
      return NextResponse.json(
        { success: false, error: "Provide rawText containing supplier catalogue lines, CSV rows, or PDF text." },
        { status: 400 }
      );
    }

    const resolvedWholesalerId = user?.id || bodyWholesalerId;
    if (autoInsert && !resolvedWholesalerId) {
      return NextResponse.json(
        { success: false, error: "Authentication or wholesalerId required when autoInsert is true." },
        { status: 401 }
      );
    }

    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "DASHSCOPE_API_KEY is not configured in environment variables yet.",
        },
        { status: 503 }
      );
    }

    const baseUrl = resolveDashscopeUrl();
    const preferredModel = (process.env.QWEN_MODEL || "qwen4-max").trim();

    // Auto-discover exact model IDs enabled on TokenPlan / Workspace
    let discoveredModels: string[] = [];
    try {
      const modelsRes = await fetch(`${baseUrl}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (modelsRes.ok) {
        const modelsJson = await modelsRes.json();
        if (Array.isArray(modelsJson?.data)) {
          discoveredModels = modelsJson.data.map((m: any) => m.id).filter(Boolean);
        }
      }
    } catch {}

    const candidateModels = Array.from(
      new Set([
        preferredModel,
        ...discoveredModels,
        "qwen4-max",
        "qwen4-plus",
        "qwen3.5-plus",
        "qwen3-coder-next",
        "qwen3-coder-plus",
        "qwen3-max-2026-01-23",
        "qwen3-max",
        "qwen3-plus",
        "qwen-plus",
      ])
    );

    const systemPrompt = `You are SupplyBridge Catalogue Normalizer, a UK B2B2C wholesale data extraction engine.
Extract every distinct product from the supplier text and return ONLY a valid JSON object (no markdown fences, no commentary) with a top-level "products" array.
Each object in "products" MUST use these exact keys:
- "sku": string (generate a clean uppercase SKU like "SB-XXXX" if missing)
- "title": string (clean, customer-ready product title)
- "category": string (e.g. "Electronics", "Home & Kitchen", "Workspace", "Logistics Supplies", "General Wholesale")
- "wholesale_price": number (numeric GBP wholesale unit cost, 2 decimals)
- "msrp": number (numeric GBP recommended retail price, typically 1.35x-1.6x wholesale_price if not stated)
- "stock": integer (available units; default to 100 if unspecified)
- "origin_warehouse": string (use "${originWarehouse}" unless a specific UK hub is mentioned)
- "description": string (concise 1-2 sentence consumer-facing retail product description highlighting materials, craftsmanship, and buyer benefits; NEVER mention wholesale cost, profit margin, or reseller value)
- "image_url": string or null (extract any http/https product photo URL from the supplier row if present, otherwise null)
- "compliance_status": string ("cleared" or "review_required" — flag "review_required" for branded trademarked goods needing IP authorization, lithium batteries/mains electronics needing UKCA/CE/WEEE docs, cosmetics/ingestibles, or restricted items)
- "compliance_note": string (brief UK compliance note, e.g. "UKCA/WEEE check recommended" or "Standard general merchandise — cleared")`;

    const targetUrl = `${baseUrl}/chat/completions`;
    let qwenJson: any = null;
    let model = preferredModel;
    let lastErrorStatus = 502;
    let lastErrorText = "";

    for (const candidate of candidateModels) {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: candidate,
          temperature: 0.1,
          enable_thinking: false,
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: `Normalize the following supplier catalogue data into structured GBP product rows:\n\n${rawText.slice(0, 24000)}`,
            },
          ],
        }),
      });

      if (res.ok) {
        qwenJson = await res.json();
        model = candidate;
        break;
      }

      lastErrorStatus = res.status;
      lastErrorText = await res.text();
      if (
        !lastErrorText.includes("AccessDenied.Unpurchased") &&
        !lastErrorText.includes("model_not_found") &&
        res.status !== 404
      ) {
        break;
      }
    }

    if (!qwenJson) {
      return NextResponse.json(
        {
          success: false,
          error: `Qwen API error (${lastErrorStatus}) at ${targetUrl}: ${lastErrorText || "Check DASHSCOPE_BASE_URL and model activation"}`,
        },
        { status: 502 }
      );
    }
    const content = qwenJson.choices?.[0]?.message?.content || "{}";
    let parsed: { products?: any[] } = {};
    try {
      parsed = JSON.parse(content);
    } catch {
      return NextResponse.json(
        { success: false, error: "Failed to parse JSON returned by Qwen", rawOutput: content },
        { status: 502 }
      );
    }

    let kybApproved = false;
    if (resolvedWholesalerId) {
      const adminCheck = createAdminSupabaseClient();
      const { data: prof } = await adminCheck
        .from("profiles")
        .select("kyb_verified, role")
        .eq("id", resolvedWholesalerId)
        .maybeSingle();
      kybApproved = Boolean(
        prof?.kyb_verified || prof?.role === "admin" || prof?.role === "managing_director"
      );
    }

    const complianceSummary: Array<{ sku: string; title: string; compliance_status: string; compliance_note: string; held_for_review: boolean }> = [];

    const normalizedProducts = (Array.isArray(parsed.products) ? parsed.products : []).map((item) => {
      const sku = String(item.sku || `SB-${Math.floor(10000 + Math.random() * 90000)}`).trim();
      const title = String(item.title || "Untitled Wholesale SKU").trim();
      const complianceStatus = item.compliance_status === "review_required" ? "review_required" : "cleared";
      const complianceNote = String(item.compliance_note || "Cleared for UK B2B2C listing").trim();
      const isActive = kybApproved && complianceStatus === "cleared";

      complianceSummary.push({
        sku,
        title,
        compliance_status: complianceStatus,
        compliance_note: complianceNote,
        held_for_review: !isActive,
      });

      return {
        wholesaler_id: resolvedWholesalerId || null,
        erp_source: erpSource,
        sku,
        title,
        category: String(item.category || "Wholesale Direct").trim(),
        wholesale_price: Number(Number(item.wholesale_price || 0).toFixed(2)),
        msrp: Number(Number(item.msrp || Number(item.wholesale_price || 0) * 1.4).toFixed(2)),
        stock: Math.max(0, Math.round(Number(item.stock ?? 100))),
        origin_warehouse: String(item.origin_warehouse || originWarehouse).trim(),
        default_logistics_partner: logisticsPartner,
        is_active: isActive,
        description: String(item.description || "").trim(),
        image_url: typeof item.image_url === "string" && /^https?:\/\//i.test(item.image_url.trim()) ? item.image_url.trim() : resolveFallbackProductImage(String(item.category || ""), title),
      };
    });

    let insertedProducts = null;
    let dbError = null;

    if (autoInsert && normalizedProducts.length > 0) {
      const adminSupabase = createAdminSupabaseClient();
      const { data, error } = await adminSupabase
        .from("products")
        .upsert(normalizedProducts, { onConflict: "wholesaler_id,sku" })
        .select();

      if (error) {
        dbError = error.message;
      } else {
        insertedProducts = data;
      }
    }

    const reviewCount = complianceSummary.filter((c) => c.compliance_status === "review_required").length;
    await sendSlackAlert({
      emoji: ":robot_face:",
      title: `Qwen Catalogue Normalized (${normalizedProducts.length} SKU${normalizedProducts.length === 1 ? "" : "s"})`,
      fields: [
        { label: "Model", value: model },
        { label: "Source", value: erpSource },
        { label: "Compliance Review", value: `${reviewCount} flagged / ${normalizedProducts.length - reviewCount} cleared` },
        { label: "Supabase Insert", value: autoInsert ? (dbError ? `Error: ${dbError}` : `${insertedProducts?.length || 0} saved`) : "Preview only" },
      ],
      footer: "Alibaba Cloud Model Studio • SupplyBridge Ops",
    });

    return NextResponse.json({
      success: true,
      model,
      count: normalizedProducts.length,
      kybApproved,
      complianceSummary,
      products: normalizedProducts,
      inserted: insertedProducts,
      dbError,
      usage: qwenJson.usage || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Catalogue normalization failed" },
      { status: 500 }
    );
  }
}
