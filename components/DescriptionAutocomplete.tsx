"use client";

import AutoGrowTextarea from "./AutoGrowTextarea";
import {useEffect, useRef, useState} from "react";

export default function DescriptionAutocomplete({endpoint, label, placeholder, initialValue = "", onValueChange, required = false, multiline = false, className = ""}: {
    endpoint: string;
    label: string;
    placeholder: string;
    initialValue?: string | null;
    onValueChange?: (value: string) => void;
    required?: boolean;
    multiline?: boolean;
    className?: string;
}) {
    const [query, setQuery] = useState(initialValue ?? "");
    const [results, setResults] = useState<string[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const initialIndex = multiline ? -1 : 0;
    const [activeIndex, setActiveIndex] = useState(initialIndex);
    const containerRef = useRef<HTMLLabelElement>(null);

    useEffect(() => {
        const handler = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        if (multiline && query.includes("\n")) {
            setResults([]);
            return;
        }
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const params = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : "";
            const response = await fetch(`${endpoint}${params}`, {signal: controller.signal}).catch(() => null);
            if (!response?.ok) return;
            const data = await response.json();
            setResults(Array.isArray(data) ? data : []);
            setActiveIndex(initialIndex);
        }, 180);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [endpoint, query, initialIndex, multiline]);

    function selectSuggestion(value: string) {
        setQuery(value);
        onValueChange?.(value);
        setIsOpen(false);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
        if (event.nativeEvent.isComposing) return;
        if (multiline) {
            if (event.key === "Enter" && (event.shiftKey || activeIndex < 0 || !isOpen)) {
                setIsOpen(false);
                return;
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                if (!results.length || event.shiftKey || query.includes("\n")) return;
                // Keep native caret navigation within a description, including wrapped lines.
                const field = event.currentTarget;
                if (!event.altKey && activeIndex < 0 &&
                    (field.selectionStart !== field.selectionEnd ||
                     field.selectionEnd !== (event.key === "ArrowDown" ? query.length : 0))) return;
            }
        }
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) setIsOpen(true);
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex(index => Math.min(index + 1, results.length - 1));
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex(index => index < 0 ? results.length - 1 : Math.max(index - 1, 0));
        }
        if (event.key === "Enter" && isOpen && results[activeIndex]) {
            event.preventDefault();
            selectSuggestion(results[activeIndex]);
        }
        if (event.key === "Escape") {setActiveIndex(initialIndex); setIsOpen(false);}
    }

    const Field = multiline ? AutoGrowTextarea : "input";
    return <label className={`${className} product-suggestion-picker`} ref={containerRef}>
        <span className="app-form-field-label">
            <span className="app-form-field-icon" aria-hidden="true">≡</span>
            <span>{label}</span>
        </span>
        <Field name="description" required={required} placeholder={placeholder} value={query}
               onChange={(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                   setQuery(event.target.value);
                   onValueChange?.(event.target.value);
                   setActiveIndex(initialIndex);
                   setIsOpen(!multiline || !event.target.value.includes("\n"));
               }}
               onFocus={() => {setActiveIndex(initialIndex); setIsOpen(!multiline || !query.includes("\n"));}} onKeyDown={onKeyDown} autoComplete="off"/>
        {isOpen && results.length > 0 ? <div className="suggestion-results" role="listbox">
            {results.map((value, index) => <button type="button" key={`${value}-${index}`}
                                                   className={index === activeIndex ? "active" : ""}
                                                   onMouseEnter={() => {if (!multiline) setActiveIndex(index);}}
                                                   onMouseDown={event => {
                                                       event.preventDefault();
                                                       selectSuggestion(value);
                                                   }}>{value}</button>)}
        </div> : null}
    </label>;
}
