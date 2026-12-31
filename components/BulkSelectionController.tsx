"use client";

import {useTranslations} from 'next-intl';
import { useLayoutEffect } from "react";
import {useSearchParams} from "next/navigation";
import {confirmBulkOperation, snapshotBulkSubmission} from './bulk-confirmation-dialog';
import {eligibleInvoiceSelection} from '@/lib/expense-invoice-action';

function selectedInputsForForm(formId: string) {
  const inputs = Array.from(
    document.querySelectorAll<HTMLInputElement>(
      `input[name="ids"][form="${formId}"]:checked, form#${formId} input[name="ids"]:checked`,
    ),
  );
  const uniqueById = new Map<string, HTMLInputElement>();
  inputs.forEach((input) => {
    if (!uniqueById.has(input.value)) uniqueById.set(input.value, input);
  });
  return Array.from(uniqueById.values());
}

function allInputsForForm(formId: string) {
  return Array.from(
    document.querySelectorAll<HTMLInputElement>(
      `input[name="ids"][form="${formId}"], form#${formId} input[name="ids"]`,
    ),
  );
}

// Modal menu rows retain their source so resizing can restore overflow actions.

function syncActionMenuVisibility(bar: HTMLElement) {
  const direct = bar.querySelector<HTMLElement>("[data-bulk-direct-actions]");
  const shortcuts = Array.from(direct?.querySelectorAll<HTMLButtonElement>("[data-bulk-shortcut]") ?? []);
  bar.querySelectorAll<HTMLButtonElement>(".bulk-action-menu-panel button").forEach(button => {
    const proxy = button.dataset.bulkActionProxy;
    const counterpart = proxy ? direct?.querySelector<HTMLElement>(proxy) : shortcuts.find(shortcut =>
      Boolean(button.name) && shortcut.name === button.name && shortcut.value === button.value
      && shortcut.getAttribute("formaction") === button.getAttribute("formaction")
      && shortcut.getAttribute("formmethod") === button.getAttribute("formmethod")
    );
    // Disabled direct controls still occupy their slot; selection does not duplicate them.
    button.hidden = Boolean(counterpart?.getClientRects().length);
  });
}

function buildFloatingButton(original: HTMLElement, label: string, icon: string, className = "", iconClassName = "") {
  const button = document.createElement("button");
  button.type = "button";
  const responsiveClasses = ["hidden-xs-down", "hidden-sp-down"].filter(name => original.classList.contains(name));
  button.className = `floating-bulk-button ${className} ${responsiveClasses.join(" ")}`.trim();
  button.setAttribute("aria-label", label);
  const sicon = document.createElement("span");
  if (icon) sicon.textContent = icon;
  else {
    const originalIcon = original.querySelector<HTMLElement>(".btn-icon");
    if (originalIcon) sicon.innerHTML = originalIcon.innerHTML;
  }
  const slabel = document.createElement("span");
  slabel.textContent = label;
  sicon.className = `btn-icon ${iconClassName}`;
  if (original.dataset.recurringStateAction !== undefined) {
    button.classList.add('floating-bulk-recurring-state');
    sicon.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v9M6.3 5.7a9 9 0 1 0 11.4 0"/></svg>';
  }
  if (['+', '＋'].includes(sicon.textContent?.trim() ?? '')) {
    sicon.textContent = '＋';
    sicon.classList.add('btn-icon-add');
  }
  slabel.className = "floating-bulk-label";
  button.appendChild(sicon);
  button.appendChild(slabel);
  //button.innerHTML = `<span class="btn-icon">${icon}</span><span class="floating-bulk-label">${label}</span>`;
  button.addEventListener("click", () => {
    if (original instanceof HTMLAnchorElement) {
      if (original.classList.contains("is-disabled") || original.getAttribute("aria-disabled") === "true") return;
      original.click();
      return;
    }

    if (original instanceof HTMLButtonElement) {
      if (original.disabled) return;
      original.click();
      return;
    }

    original.click();
  });
  return button;
}

function submitterAction(submitter: HTMLElement | null) {
  if (!(submitter instanceof HTMLButtonElement) && !(submitter instanceof HTMLInputElement)) return "";
  return submitter.name === "bulkAction" ? submitter.value : "";
}

function closeBulkActionMenus() {
  document.querySelectorAll<HTMLElement>("[data-bulk-menu][open]").forEach(menu => menu.removeAttribute("open"));
  document.querySelectorAll<HTMLElement>(".floating-bulk-menu-wrap.is-open").forEach(menu => menu.classList.remove("is-open"));
}

function bulkActions(tr: ReturnType<typeof useTranslations<'records'>>) {
  function syncConversionAction(button: HTMLButtonElement) {
    const inputs = selectedInputsForForm(button.dataset.bulkForm ?? '');
    const eligible = (button.dataset.convertEligibleIds ?? '').split(',');
    const id = inputs.length === 1 && eligible.includes(inputs[0].value) ? inputs[0].value : '';
    button.disabled = !id;
    button.setAttribute('aria-disabled', String(!id));
    button.title = id ? tr('convertType') : tr('selectASingleConvertibleRecord');
    const kind = button.dataset.bulkConvert;
    button.dataset.convertId = id && (kind === 'expenses' || kind === 'incomes') ? id : '';
  }
  function syncDirectActionGroup(group: HTMLElement) {
    const formId = group.getAttribute("data-bulk-form") ?? "";
    const selectedInputs = formId ? selectedInputsForForm(formId) : [];
    const selected = selectedInputs.length;
    const firstId = selectedInputs[0]?.value ?? "";
    const returnTo = group.getAttribute("data-return-to") ?? "";
    const bar = group.closest<HTMLElement>(".bulk-actions-bar");
    const edit = group.querySelector<HTMLAnchorElement>("[data-bulk-edit]");
    const copy = bar?.querySelector<HTMLElement>("[data-bulk-copy]");
    const shortcuts = group.querySelectorAll<HTMLButtonElement>("[data-bulk-shortcut]");
    const payment = group.querySelector<HTMLButtonElement>("[data-bulk-add-payment]");
    const credit = group.querySelector<HTMLButtonElement>("[data-bulk-add-credit]");
    const singleEnabled = selected === 1;
    const anyEnabled = selected > 0;

    if (edit) {
      const multiEditEnabled = group.getAttribute("data-bulk-multi-edit") === "true";
      const editEnabled = singleEnabled || (multiEditEnabled && selected > 1);
      edit.classList.toggle("is-disabled", !editEnabled);
      edit.setAttribute("aria-disabled", editEnabled ? "false" : "true");
      edit.dataset.bulkEditMode = selected > 1 && multiEditEnabled ? "bulk" : "single";
      const triggerAttr = group.getAttribute("data-edit-trigger-attr");
      if (triggerAttr) {
        edit.href = "#";
        if (singleEnabled) edit.setAttribute(triggerAttr, firstId);
        else edit.removeAttribute(triggerAttr);
      } else {
        const editSuffix = group.getAttribute("data-edit-suffix") ?? "/edit";
        const editTarget = `${group.getAttribute("data-edit-base") ?? ""}${firstId}${editSuffix}`;
        const editReturnSeparator = editTarget.includes("?") ? "&" : "?";
        edit.href = singleEnabled ? `${editTarget}${editReturnSeparator}returnTo=${returnTo}` : "#";
      }
    }

    if (copy) {
      const singleOnly = group.getAttribute("data-copy-single-only") === "true";
      const copyEnabled = singleOnly ? singleEnabled : anyEnabled;
      copy.classList.toggle("is-disabled", !copyEnabled);
      copy.setAttribute("aria-disabled", copyEnabled ? "false" : "true");
      if (copy instanceof HTMLButtonElement) copy.disabled = !copyEnabled;
      const triggerAttr = group.getAttribute("data-copy-trigger-attr");
      if (triggerAttr) {
        if (copy instanceof HTMLAnchorElement) copy.href = "#";
        if (singleEnabled) copy.setAttribute(triggerAttr, firstId);
        else copy.removeAttribute(triggerAttr);
        copy.dataset.bulkCopyMode = !singleOnly && selected > 1 ? "bulk" : "single";
      } else if (copy instanceof HTMLAnchorElement) {
        copy.href = singleEnabled
          ? `${group.getAttribute("data-copy-base") ?? ""}${firstId}&returnTo=${returnTo}`
          : "#";
        copy.dataset.bulkCopyMode = !singleOnly && selected > 1 ? "bulk" : "single";
      }
    }

    if (payment) {
      const paymentEnabled = anyEnabled && selectedInputs.some(input => input.dataset.paymentComplete !== "true");
      payment.disabled = !paymentEnabled;
      payment.classList.toggle("is-disabled", !paymentEnabled);
      payment.setAttribute("aria-disabled", paymentEnabled ? "false" : "true");
      if (paymentEnabled && singleEnabled) payment.setAttribute("data-expense-payment-id", firstId);
      else payment.removeAttribute("data-expense-payment-id");
    }

    if (credit) {
      const creditEnabled = singleEnabled && selectedInputs[0]?.dataset.creditComplete !== "true";
      credit.disabled = !creditEnabled;
      credit.classList.toggle("is-disabled", !creditEnabled);
      credit.setAttribute("aria-disabled", creditEnabled ? "false" : "true");
      if (creditEnabled) credit.setAttribute("data-income-credit-id", firstId);
      else credit.removeAttribute("data-income-credit-id");
    }

    shortcuts.forEach(button => {
      button.disabled = !anyEnabled;
      button.classList.toggle("is-disabled", !anyEnabled);
      if (button.dataset.recurringStateAction !== undefined) {
        const allInactive = anyEnabled && selectedInputs.every(input => {
          const row = input.closest('.recurring-mobile-item-shell, tr');
          const toggle = row?.querySelector('[role="switch"][aria-checked]');
          const card = row?.querySelector('.recurring-mobile-item');
          return toggle ? toggle.getAttribute('aria-checked') === 'false'
            : card ? card.classList.contains('recurring-mobile-item-disabled')
            : input.dataset.recurringActive === 'false';
        });
        const label = allInactive ? tr('enable') : tr('disable');
        button.value = allInactive ? 'activate' : 'deactivate';
        button.dataset.floatingLabel = label;
        button.dataset.confirmLabel = label;
        button.setAttribute('aria-label', label);
        const text = button.querySelector('[data-recurring-state-label]');
        if (text) text.textContent = label;
      }
    });
    bar?.querySelectorAll<HTMLButtonElement>("[data-bulk-action-proxy]").forEach(button => {
      const selector = button.dataset.bulkActionProxy;
      const source = selector ? group.querySelector<HTMLElement>(selector) : null;
      button.disabled = !source || source.matches(':disabled, [aria-disabled="true"], .is-disabled');
    });
  }
  function buildFloatingSelectAll(original: HTMLInputElement) {
    const label = document.createElement("label");
    label.className = "bulk-select-all-inline floating-bulk-select-all-inline mobile-record-select";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-label", original.getAttribute("aria-label") ?? tr('selectAll'));

    // const text = document.createElement("span");
    // text.textContent = original.closest("label")?.querySelector("span")?.textContent ?? "Seleziona tutti";

    checkbox.addEventListener("change", () => {
      original.checked = checkbox.checked;
      original.dispatchEvent(new Event("change", { bubbles: true }));
    });

    label.appendChild(checkbox);
    return label;
  }
  function submitterLabel(submitter: HTMLElement | null) {
    if (!submitter) return tr('thisAction');
    return submitter.getAttribute("data-confirm-label") || submitter.textContent?.trim() || tr('thisAction');
  }
  function formSubject(form: HTMLFormElement) {
    const configuredSubject = form.dataset.bulkSubject;
    if (configuredSubject) return configuredSubject;
    if (form.id === "employeeBulkForm") return "dipendenti";
    if (form.id === "supplierBulkForm") return "fornitori";
    if (form.id === "clientBulkForm") return "clienti";
    if (form.id === "incomeBulkForm") return "incassi";
    if (form.id === "expenseBulkForm") return "spese";
    if (form.id === "recurringExpenseBulkForm") return "uscite ricorrenti";
    return "record";
  }
  function makeFloatingBar(sourceBar: HTMLElement) {
    const floating = document.createElement("div");
    floating.className = "floating-bulk-actions-bar fixed";
    floating.dataset.bulkSource = sourceBar.id;
    floating.setAttribute("aria-hidden", "true");

    const inner = document.createElement("div");
    inner.className = "floating-bulk-actions-inner";
    floating.appendChild(inner);

    const selectAll = sourceBar.querySelector<HTMLInputElement>(".bulk-select-all-inline .bulk-select-all");
    if (selectAll) inner.appendChild(buildFloatingSelectAll(selectAll));

    const useButtonGroup = sourceBar.dataset.bulkButtonGroup === "true";
    const actionTarget = useButtonGroup ? document.createElement("div") : inner;
    if (useButtonGroup) {
      actionTarget.className = "floating-bulk-button-group btn-group";
      inner.appendChild(actionTarget);
    }

    const sourceMenu = sourceBar.querySelector<HTMLElement>("[data-bulk-menu]");
    const sourcePanel = sourceMenu?.querySelector<HTMLElement>(".bulk-action-menu-panel");
    if (sourceMenu && sourcePanel) {
      const menuWrap = document.createElement("div");
      menuWrap.className = "floating-bulk-menu-wrap btn-group-item";

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "floating-bulk-button floating-bulk-menu-trigger";
      trigger.setAttribute("aria-label", tr('bulkActions'));

      const caret = document.createElement("span");
      caret.className = "floating-bulk-caret btn-icon";
      caret.textContent = "▾";
      const icon = document.createElement("span");
      icon.className = "btn-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "⚙";
      const label = document.createElement("span");
      label.className = "floating-bulk-menu-label";
      label.textContent = tr('actions');
      trigger.appendChild(icon);
      trigger.appendChild(label);
      trigger.appendChild(caret);

      const panel = document.createElement("div");
      panel.className = "floating-bulk-menu-panel";

      Array.from(sourcePanel.querySelectorAll<HTMLButtonElement>("button")).forEach((sourceButton) => {
        const cloned = document.createElement("button");
        cloned.type = "button";
        cloned.innerHTML = sourceButton.innerHTML;
        cloned.className = sourceButton.className;
        cloned.addEventListener("click", () => {
          if (sourceButton.disabled) return;
          sourceButton.click();
          menuWrap.classList.remove("is-open");
        });
        panel.appendChild(cloned);
      });

      trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        if (sourceMenu.classList.contains("bulk-action-menu-disabled")) return;
        menuWrap.classList.toggle("is-open");
      });

      menuWrap.appendChild(trigger);
      menuWrap.appendChild(panel);
      actionTarget.appendChild(menuWrap);
    }

    const edit = sourceBar.querySelector<HTMLElement>("[data-bulk-edit]");
    const directCopy = sourceBar.querySelector<HTMLElement>("[data-bulk-direct-actions] [data-bulk-copy]");
    const payment = sourceBar.querySelector<HTMLElement>("[data-bulk-add-payment]");
    const credit = sourceBar.querySelector<HTMLElement>("[data-bulk-add-credit]");

    const newItem = sourceBar.querySelector<HTMLElement>("[data-bulk-new], [data-expense-new]");
    const filter = sourceBar.querySelector<HTMLElement>("[data-bulk-filter]");

    if (edit) actionTarget.appendChild(buildFloatingButton(edit, tr('edit'), "✎", "floating-bulk-edit"));
    if (payment) actionTarget.appendChild(buildFloatingButton(payment, tr('enterPayment'), "€", "floating-bulk-payment"));
    if (credit) actionTarget.appendChild(buildFloatingButton(credit, tr('enterIncomingPayment'), "€", "floating-bulk-credit"));
    if (directCopy && !directCopy.hidden) actionTarget.appendChild(buildFloatingButton(directCopy, tr('copy'), "⧉", "floating-bulk-copy"));
    const searchExport = sourceBar.querySelector<HTMLElement>("[data-bulk-search-export]");
    if (searchExport) actionTarget.appendChild(buildFloatingButton(searchExport, tr('exportData'), "⇩", "floating-bulk-search-export"));
    sourceBar.querySelectorAll<HTMLElement>("[data-bulk-shortcut]").forEach(source => {
      actionTarget.appendChild(buildFloatingButton(source, source.dataset.floatingLabel ?? tr('action'), source.dataset.floatingIcon ?? "", `floating-bulk-shortcut${source.classList.contains("hidden-xs-down") ? " hidden-xs-down" : ""}`));
    });
    if (newItem) {
      const newItemWrap = document.createElement("div");
      const label = newItem.getAttribute("data-floating-label") ?? tr('expense4');
      const icon = newItem.getAttribute("data-floating-icon") ?? (newItem.querySelector(".btn-icon") ? "" : "+");
      newItemWrap.className = "bulk-inner-container";
      newItemWrap.appendChild(buildFloatingButton(newItem, label, icon, "floating-bulk-new bulk-direct-link bulk-add-link btn btn-lg btn-primary"));
      if (filter) newItemWrap.appendChild(buildFloatingButton(filter, tr('filters'), "", "floating-bulk-filter bulk-direct-link bulk-filter-action app-filter-trigger btn btn-lg btn-default"));
      inner.appendChild(newItemWrap);
    }

    const closeList = sourceBar.closest<HTMLElement>(".mobile-record-list-pane")
      ?.querySelector<HTMLButtonElement>(".mobile-record-close");
    if (closeList) {
      const closeLabel = closeList.getAttribute("aria-label") ?? tr('closeListAndReturnToSummary');
      const closeButton = buildFloatingButton(closeList, closeLabel, "×", "floating-bulk-close btn btn-neutral btn-icon-only modal-close-button");
      closeButton.title = closeLabel;
      inner.appendChild(closeButton);
    }

    document.body.appendChild(floating);
    return floating;
  }
  function syncFloatingBar(sourceBar: HTMLElement, floating: HTMLElement) {
    syncActionMenuVisibility(sourceBar);
    const sourceActions = sourceBar.querySelectorAll<HTMLButtonElement>(".bulk-action-menu-panel button");
    floating.querySelectorAll<HTMLButtonElement>(".floating-bulk-menu-panel button").forEach((button, index) => {
      button.hidden = Boolean(sourceActions[index]?.hidden);
      button.disabled = Boolean(sourceActions[index]?.disabled);
    });
    const sourceMenu = sourceBar.querySelector<HTMLElement>("[data-bulk-menu]");
    const sourceEdit = sourceBar.querySelector<HTMLElement>("[data-bulk-edit]");
    const sourceDirectCopy = sourceBar.querySelector<HTMLElement>("[data-bulk-direct-actions] [data-bulk-copy]");
    const sourcePayment = sourceBar.querySelector<HTMLButtonElement>("[data-bulk-add-payment]");
    const sourceCredit = sourceBar.querySelector<HTMLButtonElement>("[data-bulk-add-credit]");

    const sourceSelectAll = sourceBar.querySelector<HTMLInputElement>(".bulk-select-all-inline .bulk-select-all");
    const floatingSelectAll = floating.querySelector<HTMLInputElement>(".floating-bulk-select-all-inline input");

    if (sourceSelectAll && floatingSelectAll) {
      floatingSelectAll.checked = sourceSelectAll.checked;
      floatingSelectAll.indeterminate = sourceSelectAll.indeterminate;
      floatingSelectAll.disabled = sourceSelectAll.disabled;
    }

    floating
      .querySelector(".floating-bulk-menu-trigger")
      ?.classList.toggle("is-disabled", Boolean(sourceMenu?.classList.contains("bulk-action-menu-disabled")));

    floating
      .querySelector(".floating-bulk-edit")
      ?.classList.toggle("is-disabled", Boolean(sourceEdit?.classList.contains("is-disabled")));

    floating
      .querySelector(".floating-bulk-copy")
      ?.classList.toggle("is-disabled", Boolean(sourceDirectCopy?.classList.contains("is-disabled")));

    const sourceExport = sourceBar.querySelector<HTMLElement>("[data-bulk-search-export]");
    const floatingExport = floating.querySelector<HTMLButtonElement>(".floating-bulk-search-export");
    if (floatingExport) {
      const disabled = sourceExport?.getAttribute("aria-disabled") === "true";
      floatingExport.disabled = disabled;
      floatingExport.classList.toggle("is-disabled", disabled);
      floatingExport.title = tr('exportData');
    }

    const floatingPayment = floating.querySelector<HTMLButtonElement>(".floating-bulk-payment");
    if (floatingPayment) {
      floatingPayment.disabled = Boolean(sourcePayment?.disabled);
      floatingPayment.classList.toggle("is-disabled", Boolean(sourcePayment?.disabled));
    }

    const floatingCredit = floating.querySelector<HTMLButtonElement>(".floating-bulk-credit");
    if (floatingCredit) {
      floatingCredit.disabled = Boolean(sourceCredit?.disabled);
      floatingCredit.classList.toggle("is-disabled", Boolean(sourceCredit?.disabled));
    }

    const shortcuts = sourceBar.querySelectorAll<HTMLButtonElement>("[data-bulk-shortcut]");
    floating.querySelectorAll<HTMLButtonElement>(".floating-bulk-shortcut").forEach((button, index) => {
      button.disabled = Boolean(shortcuts[index]?.disabled);
      button.classList.toggle("is-disabled", button.disabled);
      const label = shortcuts[index]?.dataset.floatingLabel;
      if (label) {
        button.setAttribute('aria-label', label);
        const text = button.querySelector('.floating-bulk-label');
        if (text) text.textContent = label;
      }
    });

  }
  return {syncDirectActionGroup, syncConversionAction, syncFloatingBar, makeFloatingBar, submitterLabel, formSubject};
}

export default function BulkSelectionController() {
  const tr = useTranslations('records');
  const query = useSearchParams().toString();
  useLayoutEffect(() => {
    const {syncDirectActionGroup, syncConversionAction, syncFloatingBar, makeFloatingBar, submitterLabel, formSubject} = bulkActions(tr);
    const confirmationAbort = new AbortController();
    let confirmationPending = false;
    async function confirmOperation(action: string, count: number, execute: () => void, excluded = 0) {
      if (confirmationPending) return;
      confirmationPending = true;
      try {
        if (await confirmBulkOperation(tr, action, count, confirmationAbort.signal, excluded)) execute();
      } finally {
        confirmationPending = false;
      }
    }
    document.querySelectorAll<HTMLInputElement>('input[name="ids"], input[data-bulk-target]').forEach(input => {
      input.checked = false;
      input.indeterminate = false;
    });
    const floatingBySource = new WeakMap<HTMLElement, HTMLElement>();

    const syncBulkControls = () => {
      document.querySelectorAll<HTMLElement>("[data-bulk-menu]").forEach((menu) => {
        const formId = menu.getAttribute("data-bulk-form") ?? "";
        const selected = formId ? selectedInputsForForm(formId).length : 0;
        menu.classList.toggle("bulk-action-menu-disabled", selected === 0);
        if (selected === 0) menu.removeAttribute("open");
      });

      document.querySelectorAll<HTMLElement>("[data-bulk-direct-actions]").forEach(syncDirectActionGroup);
      document.querySelectorAll<HTMLButtonElement>("[data-bulk-convert]").forEach(syncConversionAction);

      document.querySelectorAll<HTMLInputElement>(".bulk-select-all").forEach((checkbox) => {
        const formId = checkbox.getAttribute("data-bulk-target") ?? "";
        if (!formId) return;
        const inputs = allInputsForForm(formId);
        const checked = inputs.filter((input) => input.checked).length;
        checkbox.checked = inputs.length > 0 && checked === inputs.length;
        checkbox.indeterminate = checked > 0 && checked < inputs.length;
      });

      document.querySelectorAll<HTMLElement>(".bulk-actions-bar").forEach((bar) => {
        const floating = floatingBySource.get(bar);
        if (floating) syncFloatingBar(bar, floating);
      });
    };

    const updateFloatingVisibility = () => {
      document.querySelectorAll<HTMLElement>(".bulk-actions-bar").forEach((bar) => {
        if (!bar.querySelector("[data-bulk-menu], [data-bulk-direct-actions], [data-bulk-filter]")) return;

        let floating = floatingBySource.get(bar);
        if (!floating) {
          floating = makeFloatingBar(bar);
          floatingBySource.set(bar, floating);
          syncFloatingBar(bar, floating);
        }

        const rect = bar.getBoundingClientRect();
        const listCard = bar.closest<HTMLElement>(".record-list-card");
        const cardRect = listCard?.getBoundingClientRect();
        const hasScrollableArea = cardRect ? cardRect.bottom > 120 && cardRect.top < window.innerHeight - 80 : true;
        const mobileView = window.matchMedia("(max-width: 760px)").matches
          ? bar.closest<HTMLElement>(".mobile-record-views") : null;
        const viewHidden = mobileView?.dataset.listOpen === "false";
        const header = mobileView?.querySelector<HTMLElement>(".mobile-record-list-header");
        const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
        // The list title and close button remain above the floating actions.
        if (header) floating.style.top = `${headerBottom}px`;
        else floating.style.removeProperty("top");
        const shouldShow = !bar.hidden && !viewHidden && rect.bottom < headerBottom && hasScrollableArea;

        floating.classList.toggle("is-visible", shouldShow);
        floating.setAttribute("aria-hidden", shouldShow ? "false" : "true");
        floating.inert = !shouldShow;
        if (!shouldShow) {
          floating.querySelectorAll<HTMLElement>(".floating-bulk-menu-wrap.is-open").forEach(menu => {
            menu.classList.remove("is-open");
            menu.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
          });
        }
      });
    };

    const onChange = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;

      if (target.classList.contains("bulk-select-all")) {
        const formId = target.getAttribute("data-bulk-target") ?? "";
        if (formId) {
          allInputsForForm(formId).forEach((input) => {
            if (!input.disabled) input.checked = target.checked;
          });
        }
      }

      if (target.matches('input[name="ids"]') || target.classList.contains("bulk-select-all")) {
        syncBulkControls();
        updateFloatingVisibility();
      }
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const menuAction = target.closest('.bulk-action-menu-panel button, .bulk-action-menu-panel a');
      if (menuAction && !menuAction.matches(':disabled, [aria-disabled="true"]')) {
        window.setTimeout(closeBulkActionMenus, 0);
      }

      const conversion = target.closest<HTMLButtonElement>('[data-bulk-convert]');
      if (conversion) {
        event.preventDefault();
        syncConversionAction(conversion);
        if (!conversion.disabled && conversion.dataset.convertId) {
          closeBulkActionMenus();
          document.dispatchEvent(new CustomEvent('record-conversion:open', {detail: {kind: conversion.dataset.bulkConvert, id: Number(conversion.dataset.convertId), formId: conversion.dataset.bulkForm}}));
        }
        return;
      }

      const proxy = target.closest<HTMLButtonElement>("[data-bulk-action-proxy]");
      if (proxy) {
        event.preventDefault();
        if (proxy.disabled) return;
        const group = proxy.closest(".bulk-actions-bar")?.querySelector("[data-bulk-direct-actions]");
        const source = proxy.dataset.bulkActionProxy ? group?.querySelector<HTMLElement>(proxy.dataset.bulkActionProxy) : null;
        source?.click();
        return;
      }

      const disabledLink = target.closest<HTMLAnchorElement>(".bulk-direct-link.is-disabled");
      if (disabledLink && disabledLink.dataset.bulkEditMode !== "bulk") {
        event.preventDefault();
        return;
      }

      const bulkCopy = target.closest<HTMLElement>("[data-bulk-copy]");
      if (bulkCopy?.dataset.bulkCopyMode === "bulk") {
        const formId = bulkCopy.closest<HTMLFormElement>("form")?.id ?? "";
        if (!formId) return;
        event.preventDefault();
        const eventName = formId === "incomeBulkForm" ? "income-bulk-copy-request" : "expense-bulk-copy-request";
        document.dispatchEvent(new CustomEvent(eventName, {
          detail: {formId},
        }));
        return;
      }

      const bulkEdit = target.closest<HTMLElement>("[data-bulk-edit]");
      if (bulkEdit?.dataset.bulkEditMode === "bulk") {
        const group = bulkEdit.closest<HTMLElement>("[data-bulk-direct-actions]");
        const formId = group?.getAttribute("data-bulk-form") ?? "";
        if (!formId) return;
        event.preventDefault();
        document.dispatchEvent(new CustomEvent("bulk-edit-request", {
          detail: {formId, selectedCount: selectedInputsForForm(formId).length},
        }));
        return;
      }

      if (!target.closest(".floating-bulk-menu-wrap")) {
        document.querySelectorAll<HTMLElement>(".floating-bulk-menu-wrap.is-open").forEach((menu) => {
          menu.classList.remove("is-open");
        });
      }

      document.querySelectorAll<HTMLElement>("[data-bulk-menu][open]").forEach((menu) => {
        if (!menu.contains(target)) menu.removeAttribute("open");
      });
    };

    const onToggle = (event: Event) => {
      const menu = event.target;
      if (!(menu instanceof HTMLElement)) return;
      if (!menu.matches("[data-bulk-menu][open]")) return;

      const formId = menu.getAttribute("data-bulk-form") ?? "";
      const selected = formId ? selectedInputsForForm(formId).length : 0;
      if (selected === 0) menu.removeAttribute("open");
    };

    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!form.classList.contains("confirm-bulk-form")) return;

      event.stopImmediatePropagation();

      const selected = form.id ? selectedInputsForForm(form.id).length : form.querySelectorAll('input[name="ids"]:checked').length;
      if (!selected) {
        window.alert(tr('selectAtLeastOneRow'));
        event.preventDefault();
        return;
      }

      const submitter = event.submitter instanceof HTMLElement ? event.submitter : null;
      const action = submitterAction(submitter) || String(new FormData(form).get("bulkAction") || "");
      if (!action) {
        window.alert(tr('selectABulkAction'));
        event.preventDefault();
        return;
      }

      if (action === 'export_csv' && submitter instanceof HTMLButtonElement) {
        event.preventDefault();
        closeBulkActionMenus();
        const ids = selectedInputsForForm(form.id).map(input => input.value);
        document.dispatchEvent(new CustomEvent('export-data:open', {detail: {href: submitter.formAction, ids}}));
        return;
      }
      const label = submitterLabel(submitter);
      if (action === 'invoice_emitted') {
        event.preventDefault();
        const selectedIds = selectedInputsForForm(form.id).map(input => input.value);
        const eligible = submitter?.getAttribute('data-invoice-eligible-ids');
        const ids = eligible === null || eligible === undefined
          ? selectedIds
          : eligibleInvoiceSelection(selectedIds, eligible.split(',')).ids;
        if (!ids.length) {
          void confirmOperation('invalid_invoice', selectedIds.length, () => {});
          return;
        }
        closeBulkActionMenus();
        if (selected > 1) {
          document.dispatchEvent(new CustomEvent('bulk-edit-request', {
            detail: {formId: form.id, ids, initialStep: 'accounting', invoiceEmitted: true},
          }));
        } else {
          document.dispatchEvent(new CustomEvent('invoice-accounting-request', {
            detail: {formId: form.id, id: Number(ids[0]), kind: formSubject(form) === 'incassi' ? 'incomes' : 'expenses'},
          }));
        }
        return;
      }
      if (form.dataset.bulkConfirmModal === 'true') {
        event.preventDefault();
        const ids = selectedInputsForForm(form.id).map(input => input.value);
        const execute = snapshotBulkSubmission(form, submitter, ids, action);
        void confirmOperation(action, ids.length, execute);
        return;
      }
      const subject = formSubject(form);
      const labelSubject = ({
        incassi: tr('income6'), spese: tr('expenses2'), 'uscite ricorrenti': tr('recurringExpenses3'),
        dipendenti: tr('employeePlural'), fornitori: tr('supplierPlural'), clienti: tr('customerPlural'), scontrini: tr('receipts2')
      } as Record<string, string>)[subject] ?? subject;
      const message = tr('applyTo', {v0: label, v1: selected, v2: labelSubject});
      if (!window.confirm(message)) event.preventDefault();
    };

    let scrollFrame: number | null = null;
    const onScroll = () => {
      if (scrollFrame !== null) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null;
        updateFloatingVisibility();
      });
    };
    const onScrollOrResize = () => {
      syncBulkControls();
      updateFloatingVisibility();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeBulkActionMenus();
    };

    const onSelectionChange = () => {syncBulkControls(); updateFloatingVisibility();};
    document.addEventListener('bulk-selection-change', onSelectionChange);
    document.addEventListener("change", onChange);
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("record-view-change", onScrollOrResize);

    const frame = window.requestAnimationFrame(() => {
      syncBulkControls();
      updateFloatingVisibility();
    });

    return () => {
      confirmationAbort.abort();
      window.cancelAnimationFrame(frame);
      if (scrollFrame !== null) window.cancelAnimationFrame(scrollFrame);
      document.removeEventListener('bulk-selection-change', onSelectionChange);
      document.removeEventListener("change", onChange);
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("record-view-change", onScrollOrResize);
      document.querySelectorAll(".floating-bulk-actions-bar").forEach((bar) => bar.remove());
      closeBulkActionMenus();
    };
  }, [query, tr]);

  return null;
}
