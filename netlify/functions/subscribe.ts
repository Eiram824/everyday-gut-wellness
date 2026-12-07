import type { Config, Handler } from "@netlify/functions";
import { jsonResponse, errorResponse } from "./lib/auth.js";
import { isDatabaseConfigured, saveSubscriber, captureSystemeGuideRequest } from "./lib/db.js";
import { systemeConfig } from "./lib/systeme.js";
import { processSystemeQueue } from "./lib/systeme-queue.js";

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const MAX_REQUEST_BYTES = 16_384;
const ALLOWED_SOURCES = new Set(["ebook_lead_modal", "planner_interest_list"]);

export const config: Config = {
  path: "/api/subscribe",
  rateLimit: { windowSize: 60, windowLimit: 5, aggregateBy: ["ip"] },
};

export const handler: Handler = async (event) => {
  if (event.httpMethod !== "POST") return errorResponse(405, "Method not allowed. Expected POST.");
  if (!isDatabaseConfigured()) return errorResponse(503, "Email signup is temporarily unavailable. Please try again shortly.");

  if (!event.body) return errorResponse(400, "A signup request is required.");
  if (Buffer.byteLength(event.body, "utf8") > MAX_REQUEST_BYTES) return errorResponse(413, "The signup request is too large.");

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(event.body);
    if (!body || typeof body !== "object" || Array.isArray(body)) return errorResponse(400, "Invalid JSON request payload.");
  } catch {
    return errorResponse(400, "Invalid JSON request payload.");
  }

  if (typeof body.email !== "string") return errorResponse(400, "Please provide a valid email address.");
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_REGEX.test(email)) return errorResponse(400, "Please provide a valid email address.");

  const rawName = typeof body.name === "string" ? body.name : "Reader";
  const name = rawName.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/<[^>]*>?/gm, "").trim().slice(0, 80) || "Reader";
  const requestedSource = typeof body.source === "string" ? body.source : "ebook_lead_modal";
  const source = ALLOWED_SOURCES.has(requestedSource) ? requestedSource : "ebook_lead_modal";
  const marketingConsent = body.marketingConsent === true;

  try {
    // Persist first. The user only receives success after Supabase confirms the record.
    const subscriber = await saveSubscriber({ name, email, source, marketingConsent });

    // Systeme.io (free plan allows one tag): the `gut-reset-lead` tag sends the
    // guide email AND starts the nurture campaign. The signup form tells readers
    // that requesting the guide includes these emails (unsubscribe anytime).
    // The queue dedupes per subscriber and a scheduled function retries
    // failures, so a provider outage never blocks the PDF or double-sends.
    let emailDeliveryStatus = marketingConsent ? "not_configured" : "not_requested";
    const systeme = systemeConfig();
    if (systeme.ready && marketingConsent && source === "ebook_lead_modal") {
      try {
        const jobId = await captureSystemeGuideRequest({ name, email, source, marketingConsent, tagId: systeme.tagId });
        emailDeliveryStatus = "queued";
        try { await processSystemeQueue(jobId); } catch {
          console.warn("[Lead capture] guide-email sync will be retried");
        }
      } catch {
        emailDeliveryStatus = "unavailable";
        console.warn("[Lead capture] guide-email queue requires operator attention");
      }
    }

    return jsonResponse(200, {
      success: true,
      message: "Your free 7-Day Gentle Gut Reset Guide signup is ready.",
      subscriber: { name: subscriber.name, email: subscriber.email, marketingConsent: subscriber.marketingConsent },
      emailDeliveryStatus,
    });
  } catch (error: any) {
    console.error("[Netlify Function] Lead capture failed:", error?.message || "unknown_error");
    return errorResponse(503, "We couldn't securely save your signup just yet. Your email has not been added. Please try again.");
  }
};
