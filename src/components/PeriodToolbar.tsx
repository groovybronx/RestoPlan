import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  DatabaseBackup,
  Download,
  Lock,
  LockOpen,
  MoreVertical,
  Printer,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
  UserPlus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ActiveTab, PeriodMode } from "../types";
import { getISOWeekNumber } from "../utils/time";

interface PeriodToolbarProps {
  activeTab: ActiveTab;
  restaurantName: string;
  periodMode: PeriodMode;
  onPeriodModeChange: (mode: PeriodMode) => void;
  periodLabel: string;
  activeMonday: Date;
  isWeekPublished: boolean;
  onTogglePublishWeek: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNavigate: (direction: -1 | 1) => void;
  onToday: () => void;
  onCopyPreviousWeek: () => void;
  onFillGaps: () => void;
  onAutoPlan: () => void;
  activeWeekTemplateName: string;
  activeWeekTemplateColor: string;
  onOpenWeekTemplates: () => void;
  onOpenImportExport: () => void;
  onExportJSON: () => void;
  onReopenOnboarding: () => void;
}

const PERIOD_OPTIONS: Array<{ id: PeriodMode; label: string }> = [
  { id: "DAY", label: "Jour" },
  { id: "WEEK", label: "Semaine" },
  { id: "MONTH", label: "Mois" },
];

export function PeriodToolbar({
  activeTab,
  restaurantName,
  periodMode,
  onPeriodModeChange,
  periodLabel,
  activeMonday,
  isWeekPublished,
  onTogglePublishWeek,
  alertCount,
  onOpenAlerts,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onNavigate,
  onToday,
  onCopyPreviousWeek,
  onFillGaps,
  onAutoPlan,
  activeWeekTemplateName,
  activeWeekTemplateColor,
  onOpenWeekTemplates,
  onOpenImportExport,
  onExportJSON,
  onReopenOnboarding,
}: PeriodToolbarProps) {
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const weekNumber = getISOWeekNumber(activeMonday);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not(:disabled)',
        ) ?? [],
      );
      if (items.length === 0) return;
      e.preventDefault();
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      const nextIdx =
        e.key === "ArrowDown"
          ? idx < 0
            ? 0
            : (idx + 1) % items.length
          : idx <= 0
            ? items.length - 1
            : idx - 1;
      items[nextIdx]?.focus();
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const navPrevLabel =
    periodMode === "DAY"
      ? "Jour précédent"
      : periodMode === "WEEK"
        ? "Semaine précédente"
        : "Mois précédent";
  const navNextLabel =
    periodMode === "DAY"
      ? "Jour suivant"
      : periodMode === "WEEK"
        ? "Semaine suivante"
        : "Mois suivant";

  return (
    <header className="no-print sticky top-0 z-40 h-14 bg-surface border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2">
      {/* Left: date stepper + week pill + publish lock indicator */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <div className="flex items-center rounded-lg border border-border bg-surface overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(-1)}
            aria-label={navPrevLabel}
            className="h-8 w-8 flex items-center justify-center text-fg-secondary hover:bg-hover transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToday}
            title="Revenir à aujourd'hui"
            className="h-8 px-2.5 sm:px-3 text-xs sm:text-[13px] font-medium text-fg hover:bg-hover transition-colors whitespace-nowrap capitalize border-x border-border"
          >
            {periodLabel}
          </button>
          <button
            type="button"
            onClick={() => onNavigate(1)}
            aria-label={navNextLabel}
            className="h-8 w-8 flex items-center justify-center text-fg-secondary hover:bg-hover transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {periodMode !== "MONTH" && (
          <span className="hidden sm:inline-flex items-center h-7 px-2.5 rounded-md bg-muted text-[11px] font-medium text-fg-secondary whitespace-nowrap">
            Semaine {weekNumber}
          </span>
        )}

        {activeTab === "planning" && periodMode !== "MONTH" && (
          <button
            type="button"
            onClick={onTogglePublishWeek}
            title={
              isWeekPublished
                ? "Semaine publiée et verrouillée (cliquer pour repasser en brouillon)"
                : "Semaine en brouillon (cliquer pour publier et verrouiller)"
            }
            aria-label={
              isWeekPublished
                ? "Déverrouiller la semaine publiée"
                : "Publier et verrouiller la semaine"
            }
            className={`hidden md:inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors ${
              isWeekPublished
                ? "rp-badge-success"
                : "border-transparent text-fg-muted hover:bg-hover hover:text-fg"
            }`}
          >
            {isWeekPublished ? (
              <Lock className="w-4 h-4" />
            ) : (
              <LockOpen className="w-4 h-4" />
            )}
          </button>
        )}

        <span className="hidden xl:inline text-xs text-fg-muted truncate ml-1">
          {restaurantName}
        </span>
      </div>

      {/* Center: Day | Week | Month segmented tabs */}
      <div
        role="tablist"
        aria-label="Période affichée"
        className="flex items-center gap-1 h-full shrink-0"
      >
        {PERIOD_OPTIONS.map((opt) => {
          const isActive = periodMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onPeriodModeChange(opt.id)}
              className={`relative h-full px-2.5 sm:px-3.5 text-xs sm:text-[13px] font-medium transition-colors flex items-center ${
                isActive
                  ? "text-fg font-semibold"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {opt.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-1 right-1 h-0.5 rounded-t bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Right: compact icon controls + overflow menu + primary publish button */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {activeTab === "planning" && (
          <>
            <div className="hidden sm:flex items-center gap-0.5 pr-1.5 mr-0.5 border-r border-border">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Annuler"
                aria-label="Annuler la dernière action"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-secondary hover:bg-hover disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Rétablir"
                aria-label="Rétablir l'action annulée"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-secondary hover:bg-hover disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            {periodMode === "WEEK" && (
              <>
                <button
                  type="button"
                  onClick={onOpenWeekTemplates}
                  title={`Modèle actif : ${activeWeekTemplateName} — Cliquer pour prévisualiser ou changer`}
                  aria-label={`Modèle de la semaine : ${activeWeekTemplateName}`}
                  className="h-8 px-2 sm:px-2.5 rounded-lg border border-border bg-surface/70 hover:bg-hover flex items-center gap-1.5 text-xs font-medium text-fg transition-colors max-w-[180px]"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeWeekTemplateColor }}
                  />
                  <span className="hidden lg:inline truncate">
                    {activeWeekTemplateName}
                  </span>
                  <CalendarRange className="w-3.5 h-3.5 text-fg-muted shrink-0 lg:hidden" />
                </button>
                <button
                  type="button"
                  onClick={onAutoPlan}
                  disabled={isWeekPublished}
                  title={
                    isWeekPublished
                      ? "Semaine publiée : repassez en brouillon pour auto-planifier"
                      : "Auto-planifier la semaine"
                  }
                  aria-label="Auto-planifier la semaine"
                  className="h-8 px-2 sm:px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium text-fg-secondary hover:bg-hover hover:text-accent disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  <span className="hidden lg:inline">Auto-planifier</span>
                </button>
              </>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onOpenAlerts}
          title="Voir les alertes et conflits"
          aria-label={`Voir les alertes (${alertCount})`}
          className={`relative h-8 px-2 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors ${
            alertCount > 0
              ? "rp-badge-warning hover:brightness-95"
              : "text-success-fg hover:bg-success-soft"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span className="text-[11px]">{alertCount}</span>
        </button>

        {activeTab === "planning" && (
          <div className="relative" ref={menuRef}>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Plus d'actions"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-secondary hover:bg-hover transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-56 rounded-xl border border-border bg-surface shadow-lg py-1.5 z-50"
              >
                {periodMode === "WEEK" && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isWeekPublished}
                      onClick={() => {
                        setMenuOpen(false);
                        onFillGaps();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-fg hover:bg-hover disabled:opacity-40 flex items-center gap-2.5"
                    >
                      <UserPlus className="w-4 h-4 text-warning" />
                      Combler avec les Extras
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isWeekPublished}
                      onClick={() => {
                        setMenuOpen(false);
                        onCopyPreviousWeek();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-fg hover:bg-hover disabled:opacity-40 flex items-center gap-2.5"
                    >
                      <Copy className="w-4 h-4 text-accent" />
                      Copier semaine précédente
                    </button>
                    <div className="my-1 border-t border-border" />
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenImportExport();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-fg hover:bg-hover flex items-center gap-2.5"
                >
                  <DatabaseBackup className="w-4 h-4 text-accent" />
                  Sauvegardes & Import/Export
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportJSON();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-fg hover:bg-hover flex items-center gap-2.5"
                >
                  <Download className="w-4 h-4 text-fg-muted" />
                  Exporter JSON
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    window.print();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-fg hover:bg-hover flex items-center gap-2.5"
                >
                  <Printer className="w-4 h-4 text-fg-muted" />
                  Imprimer le planning
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onReopenOnboarding();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-danger-fg hover:bg-danger-soft flex items-center gap-2.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  Assistant de configuration
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "planning" && periodMode !== "MONTH" && (
          <button
            type="button"
            onClick={onTogglePublishWeek}
            className={`h-8 sm:h-9 px-3 sm:px-4 rounded-full text-xs sm:text-[13px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-xs ${
              isWeekPublished
                ? "bg-success hover:brightness-95 text-white"
                : "bg-accent hover:bg-accent-hover text-white"
            }`}
          >
            {isWeekPublished ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Publié · Brouillon</span>
                <span className="sm:hidden">Publié</span>
              </>
            ) : (
              <>
                <span className="hidden sm:inline">Publier le planning</span>
                <span className="sm:hidden">Publier</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
