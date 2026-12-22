import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * /api/payment-requests
 *   POST    — public: the rating page on naguibselim.com sends a request here.
 *   GET     — call-center page: list requests (newest first).
 *   PATCH   — call-center page: change status / add a note.
 *
 * The website only ever calls POST. Supabase is reached with the service
 * role here on the server, so no database key is exposed on the website.
 */

const ALLOWED_ORIGINS = [
  "https://naguibselim.com",
  "https://www.naguibselim.com",
  "https://gv7tc1-4b.myshopify.com",
];

const TYPES = ["branch", "collection", "wallet"] as const;
const STATUSES = ["new", "contacted", "no_answer", "scheduled", "done", "cancelled"] as const;

function cors(req: NextRequest) {
  const origin = req.headers.get("origin") || "";
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

const clip = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
};

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

export async function POST(req: NextRequest) {
  const headers = cors(req);
  try {
    const origin = req.headers.get("origin") || "";
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return NextResponse.json({ ok: false, error: "Origin not allowed" }, { status: 403, headers });
    }
    const b = await req.json();

    // Honeypot: a hidden field real visitors never fill. Pretend success.
    if (clip(b.website, 200)) return NextResponse.json({ ok: true }, { headers });

    const type = String(b.type || "");
    if (!TYPES.includes(type as (typeof TYPES)[number])) {
      return NextResponse.json({ ok: false, error: "Unknown request type" }, { status: 400, headers });
    }
    const phone = (clip(b.phone, 30) || "").replace(/[^\d+]/g, "");
    if (phone.replace(/\D/g, "").length < 8) {
      return NextResponse.json({ ok: false, error: "Phone number is required" }, { status: 400, headers });
    }
    if (type === "branch" && !clip(b.branch_key, 60)) {
      return NextResponse.json({ ok: false, error: "Choose a branch" }, { status: 400, headers });
    }
    if (type === "collection" && !clip(b.address, 400) && !clip(b.location_url, 300)) {
      return NextResponse.json({ ok: false, error: "Address or location is required" }, { status: 400, headers });
    }
    if (type === "wallet" && !clip(b.wallet_number, 30)) {
      return NextResponse.json({ ok: false, error: "Wallet number is required" }, { status: 400, headers });
    }

    const loc = clip(b.location_url, 300);
    const row = {
      request_type: type,
      customer_name: clip(b.customer_name, 120),
      phone,
      wallet_number: clip(b.wallet_number, 30),
      branch_key: clip(b.branch_key, 60),
      branch_name: clip(b.branch_name, 120),
      source_branch: clip(b.source_branch, 60),
      preferred_time: clip(b.preferred_time, 120),
      address: clip(b.address, 400),
      location_url: loc && /^https:\/\/(www\.)?google\.[a-z.]+\/maps\?q=-?[\d.]+,-?[\d.]+$/.test(loc) ? loc : null,
      note: clip(b.note, 600),
      lang: clip(b.lang, 5),
      page_url: clip(b.page_url, 300),
    };

    const sb = createServiceClient();
    const { error } = await sb.from("payment_requests").insert(row);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500, headers });
  }
}

export async function GET() {
  try {
    const sb = createServiceClient();
    const { data, error } = await sb
      .from("payment_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return NextResponse.json({ ok: true, requests: data ?? [] });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const b = await req.json();
    const id = Number(b.id);
    if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) {
        return NextResponse.json({ ok: false, error: "Bad status" }, { status: 400 });
      }
      patch.status = b.status;
    }
    if (b.cc_note !== undefined) patch.cc_note = clip(b.cc_note, 1000);
    const sb = createServiceClient();
    const { error } = await sb.from("payment_requests").update(patch).eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
