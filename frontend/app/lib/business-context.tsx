"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Business, getBusinesses } from "./api";

type BusinessContextValue = {
  businesses: Business[];
  business: Business | null;
  businessId: string;
  setBusinessId: (id: string) => void;
  loading: boolean;
  error: string;
  refreshBusinesses: () => Promise<void>;
};

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setSelectedBusinessId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await getBusinesses();
      setBusinesses(rows);
      const savedId = window.localStorage.getItem("whatsapp-order-book-business");
      const nextId = rows.some((item) => item.id === savedId) ? savedId! : rows[0]?.id ?? "";
      setSelectedBusinessId(nextId);
      if (nextId) window.localStorage.setItem("whatsapp-order-book-business", nextId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load businesses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBusinesses();
  }, [refreshBusinesses]);

  const setBusinessId = useCallback((id: string) => {
    setSelectedBusinessId(id);
    window.localStorage.setItem("whatsapp-order-book-business", id);
  }, []);

  const value = useMemo(() => ({
    businesses,
    business: businesses.find((item) => item.id === businessId) ?? null,
    businessId,
    setBusinessId,
    loading,
    error,
    refreshBusinesses,
  }), [businesses, businessId, setBusinessId, loading, error, refreshBusinesses]);

  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
}

export function useBusiness() {
  const context = useContext(BusinessContext);
  if (!context) throw new Error("useBusiness must be used inside BusinessProvider.");
  return context;
}
