"use client";

import {useTranslations} from 'next-intl';
import Link from 'next/link';
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";

type Props = {
    currentStep: number;
    submitStep: number;
    onBack: () => void;
    onNext: () => void;
    onCancel?: () => void;
    cancelHref?: string;
    backLabel?: string;
    submitLabel: string;
    submittingLabel?: string;
    isSubmitting?: boolean;
    nextDisabled?: boolean;
    submitDisabled?: boolean;
    error?: string | null;
};

export default function MobileFormStickyActions({
                                                    currentStep,
                                                    submitStep,
                                                    onBack,
                                                    onNext,
                                                    onCancel,
                                                    cancelHref,
                                                    backLabel,
                                                    submitLabel,
                                                    submittingLabel,
                                                    isSubmitting = false,
                                                    nextDisabled = false,
                                                    submitDisabled = false,
                                                    error,
                                                }: Props) {
    const t = useTranslations('common');
    const anchorRef = useRef<HTMLSpanElement>(null);
    const [host, setHost] = useState<HTMLElement | null>(null);
    const showBack = currentStep > 1;
    const showSubmit = currentStep >= submitStep;

    useLayoutEffect(() => {
        const modal = anchorRef.current?.closest<HTMLElement>(".edit-expense-client-modal.app-wizard-modal");
        // Controls outside a native modal dialog are inert while it is open.
        setHost(modal ?? anchorRef.current?.closest("dialog") ?? document.body);
        if (!modal) return;

        // Android can settle the visible area after opening, before any input is focused.
        const viewport = window.visualViewport;
        const measure = () => {
            const height = viewport?.height || window.innerHeight;
            modal.style.setProperty("--expense-visible-height", height + "px");
            modal.style.setProperty("--expense-visible-top", (viewport?.offsetTop ?? 0) + "px");
        };
        measure();
        const frame = window.requestAnimationFrame(measure);
        modal.addEventListener("animationend", measure);
        viewport?.addEventListener("resize", measure);
        viewport?.addEventListener("scroll", measure);
        window.addEventListener("resize", measure);
        return () => {
            window.cancelAnimationFrame(frame);
            modal.removeEventListener("animationend", measure);
            viewport?.removeEventListener("resize", measure);
            viewport?.removeEventListener("scroll", measure);
            window.removeEventListener("resize", measure);
            modal.style.removeProperty("--expense-visible-height");
            modal.style.removeProperty("--expense-visible-top");
        };
    }, []);

    useEffect(() => {
        const form = anchorRef.current?.closest("form");
        if (!form || showSubmit) return;

        const inputs = Array.from(form.querySelectorAll<HTMLInputElement>("input:not([type='hidden']):not([type='file'])"));
        const previousHints = inputs.map(input => input.getAttribute("enterkeyhint"));
        inputs.forEach(input => input.setAttribute("enterkeyhint", "next"));

        function handleEnter(event: KeyboardEvent) {
            if (event.key !== "Enter" || event.defaultPrevented || event.isComposing || event.repeat) return;
            const target = event.target;
            if (!(target instanceof HTMLElement) || !form!.contains(target)) return;
            if (target.closest("textarea, select, button, a")) return;

            const suggestionScope = target.closest<HTMLElement>(
                ".product-suggestion-picker, .entity-autocomplete, .app-autocomplete-control",
            );
            if (suggestionScope?.querySelector("[role='listbox']")) return;

            event.preventDefault();
            onNext();
        }

        document.addEventListener("keydown", handleEnter);
        return () => {
            document.removeEventListener("keydown", handleEnter);
            inputs.forEach((input, index) => {
                const previousHint = previousHints[index];
                if (previousHint === null) input.removeAttribute("enterkeyhint");
                else input.setAttribute("enterkeyhint", previousHint);
            });
        };
    }, [currentStep, onNext, showSubmit]);

    const actions = <div className="mobile-form-sticky-actions">
        {error ? <p className="inline-warning full">{error}</p> : null}
        <div className="app-form-wizard-actions-row mobile-form-sticky-actions-row">
            {showBack ? (
                <button className="btn btn-lg btn-ghost" type="button" onClick={onBack}>
                    <span className="btn-icon">←</span> {backLabel ?? t('back')}
                </button>
            ) : onCancel ? (
                <button className="btn btn-lg btn-default" type="button" onClick={onCancel}>
                    <span className="btn-icon">×</span> {t('cancel')}
                </button>
            ) : cancelHref ? (
                <Link data-page-transition="backward" className="btn btn-lg btn-default" href={cancelHref}><span className="btn-icon">×</span> {t('cancel')}</Link>
            ) : (
                <span aria-hidden="true"/>
            )}

            {showSubmit ? (
                <button className="btn btn-lg btn-primary" type="button"
                        disabled={isSubmitting || submitDisabled}
                        onClick={() => anchorRef.current?.closest("form")?.requestSubmit()}>
                    <span className="btn-icon">✓</span> {isSubmitting ? submittingLabel ?? t('saving') : submitLabel}
                </button>
            ) : (
                <button className="btn btn-lg btn-primary" type="button" disabled={nextDisabled} onClick={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    onNext();
                }}>
                    {t('next')} <span className="btn-icon">→</span>
                </button>
            )}
        </div>
    </div>;

    return <>
        <span ref={anchorRef} className="mobile-form-sticky-actions-anchor" aria-hidden="true"/>
        {host && createPortal(host === document.body || host.tagName === "DIALOG" ? actions : (
            <div className="expense-wizard-footer" onMouseDown={event => event.stopPropagation()}>
                {actions}
            </div>
        ), host)}
    </>;
}
