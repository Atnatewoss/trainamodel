"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

type Theme = "light" | "dark";

export function ThemeToggle({
  withLabel = false,
  className,
}: {
  withLabel?: boolean;
  className?: string;
}) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    function sync() {
      setTheme(
        document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      );
    }

    // Sync with the inline theme script after hydration.
    sync();
    window.addEventListener("tam-theme-change", sync);
    return () => window.removeEventListener("tam-theme-change", sync);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("tam-theme", next);
    setTheme(next);
    window.dispatchEvent(new Event("tam-theme-change"));
  }

  if (!theme) {
    return <div className={cn("size-[30px]", className)} aria-hidden />;
  }

  const Icon = theme === "dark" ? Moon : Sun;

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        withLabel ? "btn btn-secondary" : "icon-btn",
        className,
      )}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
    >
      <Icon className="size-4" />
      {withLabel ? (
        <span>{theme === "dark" ? "Dark" : "Light"}</span>
      ) : null}
    </button>
  );
}
