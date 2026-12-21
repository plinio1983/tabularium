"use client";

import {useState} from "react";

export default function CopyValueButton({value, label = "valore"}: {value: string; label?: string}) {
  const [copied, setCopied] = useState(false);

  async function copyValue() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 900);
    } catch {
      window.prompt("Copia manualmente il valore", value);
    }
  }

  return <button
    type="button"
    className="copy-value-button"
    title={copied ? "Valore copiato" : "Copia " + label}
    aria-label={copied ? "Valore copiato" : "Copia " + label}
    onClick={copyValue}
    disabled={!value}
  ><span className="btn-icon">{copied ? "✓" : "⧉"}</span></button>;
}
