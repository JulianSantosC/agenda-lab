"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import "./accessibility.css";

const storageKey = "agendalab-accessibility";
const textSizes = [100, 110, 120, 130, 140, 150];
const switches = [
  { key: "highContrast", label: "Alto contraste", description: "Fondo oscuro y texto claro con mayor contraste.", attribute: "data-high-contrast" },
  { key: "underlineLinks", label: "Subrayar enlaces", description: "Distingue los enlaces sin depender del color.", attribute: "data-underline-links" },
  { key: "textSpacing", label: "Aumentar espaciado del texto", description: "Más espacio entre líneas, palabras y letras.", attribute: "data-text-spacing" },
  { key: "grayscale", label: "Escala de grises", description: "Quita los colores de la interfaz.", attribute: "data-grayscale" },
  { key: "pauseAnimations", label: "Pausar animaciones", description: "Detiene transiciones y movimientos.", attribute: "data-pause-animations" },
] as const;

const defaults = {
  highContrast: false, underlineLinks: true, textSpacing: false, grayscale: false, pauseAnimations: false, textSize: 100,
};

function readPreferences() {
  const preferences = { ...defaults };
  try {
    preferences.highContrast = localStorage.getItem("agendalab-high-contrast") === "true";
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    for (const { key } of switches) {
      if (typeof saved?.[key] === "boolean") preferences[key] = saved[key];
    }
    if (textSizes.includes(saved?.textSize)) preferences.textSize = saved.textSize;
  } catch {
    // Preferences still work in memory if local storage is unavailable.
  }
  return preferences;
}

const AccessibilityContext = createContext({
  highContrast: false,
  toggleContrast: () => {},
  openPanel: () => {},
});

export function useAccessibility() {
  return useContext(AccessibilityContext);
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(defaults);
  const dialog = useRef<HTMLDialogElement>(null);
  const sizeIndex = textSizes.indexOf(preferences.textSize);

  useEffect(() => {
    setPreferences(readPreferences());
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    for (const { key, attribute } of switches) {
      root.toggleAttribute(attribute, preferences[key]);
    }
    root.style.setProperty("--accessibility-text-size", `${preferences.textSize}%`);
  }, [preferences]);

  function update(next: typeof defaults) {
    setPreferences(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      localStorage.removeItem("agendalab-high-contrast");
    } catch {
      // Keep the requested changes for the current visit.
    }
  }

  const toggleContrast = () => update({ ...preferences, highContrast: !preferences.highContrast });
  const openPanel = () => dialog.current?.showModal();

  function renderSwitch({ key, label, description }: (typeof switches)[number]) {
    return (
      <label key={key} className={key === "highContrast" ? "accessibility-setting featured" : "accessibility-setting"}>
        <span><strong>{label}</strong><small id={`accessibility-${key}`}>{description}</small></span>
        <input className="accessibility-switch" type="checkbox" role="switch" checked={preferences[key]}
          aria-label={label} aria-describedby={`accessibility-${key}`}
          onChange={(event) => update({ ...preferences, [key]: event.currentTarget.checked })} />
      </label>
    );
  }

  return (
    <AccessibilityContext.Provider value={{ highContrast: preferences.highContrast, toggleContrast, openPanel }}>
      {children}
      <dialog ref={dialog} id="accessibility-panel" className="accessibility-panel"
        aria-labelledby="accessibility-title" aria-describedby="accessibility-intro">
        <div className="accessibility-heading">
          <Image src="/availability/accessibility.svg" width={24} height={24} alt="" />
          <h2 id="accessibility-title">Herramientas de accesibilidad</h2>
          <button type="button" autoFocus className="accessibility-close" aria-label="Cerrar herramientas de accesibilidad"
            onClick={() => dialog.current?.close()}><span aria-hidden="true">×</span></button>
        </div>
        <p className="accessibility-description" id="accessibility-intro">Ajuste la visualización según sus necesidades. Sus preferencias se guardan en este dispositivo.</p>
        {renderSwitch(switches[0])}
        <fieldset className="accessibility-size">
          <legend>Tamaño del texto</legend>
          <div>
            <button type="button" aria-label="Reducir tamaño del texto" disabled={sizeIndex === 0}
              onClick={() => update({ ...preferences, textSize: textSizes[sizeIndex - 1] })}>A−</button>
            <output aria-label="Tamaño del texto actual">{preferences.textSize} %</output>
            <button type="button" aria-label="Aumentar tamaño del texto" disabled={sizeIndex === textSizes.length - 1}
              onClick={() => update({ ...preferences, textSize: textSizes[sizeIndex + 1] })}>A+</button>
          </div>
        </fieldset>
        {switches.slice(1).map(renderSwitch)}
        <section className="accessibility-resources" aria-labelledby="accessibility-resources-title">
          <h3 id="accessibility-resources-title">Recursos</h3>
          <a href="https://fenascol.org.co/centro-de-relevo/" target="_blank" rel="noopener noreferrer">
            Centro de Relevo (personas sordas o con hipoacusia)<span className="catalog-visually-hidden">, abre en otra pestaña</span>
          </a>
          <Link href="/accessibility" onClick={() => dialog.current?.close()}>Declaración de accesibilidad</Link>
          <details>
            <summary>Atajos de teclado</summary>
            <ul>
              <li><kbd>Tab</kbd> y <kbd>Mayús + Tab</kbd> para avanzar y retroceder entre controles.</li>
              <li><kbd>Enter</kbd> para abrir enlaces y activar botones.</li>
              <li><kbd>Espacio</kbd> para cambiar un interruptor.</li>
              <li><kbd>Esc</kbd> para cerrar este panel.</li>
            </ul>
          </details>
        </section>
        <button type="button" className="catalog-button secondary accessibility-reset" onClick={() => update(defaults)}>
          Restablecer ajustes
        </button>
      </dialog>
    </AccessibilityContext.Provider>
  );
}
