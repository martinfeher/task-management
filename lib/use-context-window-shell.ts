"use client";

import { useCallback, useEffect, useState } from "react";

/** Keeps a context window mounted through the close animation. */
export function useContextWindowShell(isOpen: boolean) {
  const [shellMounted, setShellMounted] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setShellMounted(true);
    }
  }, [isOpen]);

  const onExited = useCallback(() => {
    setShellMounted(false);
  }, []);

  return {
    showShell: isOpen || shellMounted,
    motionOpen: isOpen,
    onExited,
  };
}