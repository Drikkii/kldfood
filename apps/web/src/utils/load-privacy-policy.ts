import { fetchPrivacyPolicy } from "../api/client";
import { FALLBACK_PRIVACY_POLICY, type PrivacyPolicy } from "../data/privacy-policy";

/** Политика с сервера (правится в админке); без API — встроенная копия. */
export async function loadPrivacyPolicy(): Promise<PrivacyPolicy> {
  try {
    const { policy } = await fetchPrivacyPolicy();
    if (!policy?.documents?.length) return FALLBACK_PRIVACY_POLICY;
    return policy;
  } catch {
    return FALLBACK_PRIVACY_POLICY;
  }
}
