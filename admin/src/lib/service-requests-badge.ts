/**
 * How the service requests screen tells the shell its pending count has changed
 * (SVC-442), the same way the KYC screen does (kyc-badge.ts).
 */
import { createContext, useContext } from "react";

const ServiceRequestsBadgeContext = createContext<() => void>(() => {});

export const ServiceRequestsBadgeProvider = ServiceRequestsBadgeContext.Provider;

export function useRefreshServiceRequestsBadge(): () => void {
  return useContext(ServiceRequestsBadgeContext);
}
