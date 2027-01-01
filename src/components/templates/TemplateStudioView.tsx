import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  GripVertical,
  Lock,
  LockOpen,
  Moon,
  Plus,
  Star,
  Sun,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  buildAllOpenSlots,
  buildOpenSlotsFromSettings,
  getWeekTemplateTotalHours,
  isTemplateSlotOpen,
  TEMPLATE_COLOR_PALETTE,
  templateSlotKey,
} from "../../domain/weekTemplates";
import {
  FALLBACK_ROLE_COLOR,
  getRoleCardTintStyle,
} from "../../styles/palette";
import type {
  Database,
  Role,
  RolesMap,
  ServiceType,
  Shift,
  ShiftTemplate,
  WeekTemplate,
  WeekTemplateShift,
} from "../../types";
import {
  DAYS,
  formatHours,
  formatServiceLabel,
  generateId,
} from "../../utils/time";
import { TemplateShiftEditorModal } from "./TemplateShiftEditorModal";

interface TemplateStudioViewProps {
  db: Database;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  salleRoles: Role[];
  cuisineRoles: Role[];
  weekShifts: Shift[];
  onUpsertTemplate: (template: WeekTemplate) => void;
  onSaveFromCurrentWeek: (
    name: string,
    description?: string,
  ) => WeekTemplate | null;
  onDuplicateTemplate: (templateId: string) => WeekTemplate | null;
  onSetDefaultTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
}

type StudioDragPayload =
  | { kind: "palette_role"; role: Role }
  | { kind: "palette_shift_template"; shiftTemplate: ShiftTemplate }
  | { kind: "grid_shift"; shift: WeekTemplateShift };

interface PaletteRoleChipProps {
  role: Role;
}

function PaletteRoleChip({ role }: PaletteRoleChipProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette_role_${role.id}`,
    data: { kind: "palette_role", role } satisfies StudioDragPayload,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{
        ...getRoleCardTintStyle(role.color, { borderAlpha: "55" }),
        opacity: isDragging ? 0.45 : 1,
      }}
      className="px-2.5 py-1.5 rounded-lg border cursor-grab active:cursor-grabbing flex items-center justify-between gap-2 text-xs font-medium text-fg select-none transition-all hover:brightness-97 dark:hover:brightness-110"
    >
      <span className="truncate">{role.name}</span>
      <GripVertical className="w-3.5 h-3.5 text-fg-muted shrink-0" />
    </div>
  );
}

interface PaletteShiftTemplateChipProps {
  shiftTemplate: ShiftTemplate;
  role: Role | undefined;
}

function PaletteShiftTemplateChip({
  shiftTemplate,
  role,
}: PaletteShiftTemplateChipProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette_stpl_${shiftTemplate.id}`,
    data: {
      kind: "palette_shift_template",
      shiftTemplate,
    } satisfies StudioDragPayload,
  });

  const color = role?.color ?? FALLBACK_ROLE_COLOR;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{
        ...getRoleCardTintStyle(color, { borderAlpha: "55" }),
        opacity: isDragging ? 0.45 : 1,
      }}
      className="px-2.5 py-1.5 rounded-lg border cursor-grab active:cursor-grabbing select-none transition-all hover:brightness-97 dark:hover:brightness-110"
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-xs font-semibold text-fg truncate">
          {shiftTemplate.name}
        </span>
        <GripVertical className="w-3.5 h-3.5 text-fg-muted shrink-0" />
      </div>
      <div className="text-[10px] text-fg-muted mt-0.5 flex items-center gap-1.5">
        <span>{formatServiceLabel(shiftTemplate.service)}</span>
        <span>·</span>
        <span>
          {shiftTemplate.startTime}–{shiftTemplate.endTime}
        </span>
      </div>
    </div>
  );
}

interface GridTemplateShiftCardProps {
  shift: WeekTemplateShift;
  role: Role | undefined;
  employeeLabel: string | null;
  onEdit: () => void;
}

function GridTemplateShiftCard({
  shift,
  role,
  employeeLabel,
  onEdit,
}: GridTemplateShiftCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `grid_shift_${shift.id}`,
    data: { kind: "grid_shift", shift } satisfies StudioDragPayload,
  });

  const color = role?.color ?? FALLBACK_ROLE_COLOR;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onEdit}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
      style={{
        ...getRoleCardTintStyle(color, { borderAlpha: "55" }),
        opacity: isDragging ? 0.35 : 1,
      }}
      title="Cliquer pour éditer les horaires ou pré-assigner un équipier · Glisser pour déplacer"
      className="px-2 py-1.5 rounded-md border cursor-grab active:cursor-grabbing text-[10px] leading-tight select-none transition-all hover:brightness-97 dark:hover:brightness-110"
    >
      <div className="font-semibold text-fg truncate">
        {role?.name ?? "Poste"}
      </div>
      <div className="text-[9px] text-fg-muted tabular-nums mt-0.5">
        {shift.startTime}–{shift.endTime}
      </div>
      {employeeLabel && (
        <div className="mt-0.5 inline-flex items-center gap-1 px-1 py-0.2 rounded bg-accent/15 text-accent font-medium text-[9px] max-w-full truncate">
          <User className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{employeeLabel}</span>
        </div>
      )}
    </div>
  );
}

interface DroppableStudioCellProps {
  dayOfWeek: number;
  service: ServiceType;
  isOpen: boolean;
  shifts: WeekTemplateShift[];
  rolesMap: RolesMap;
  employeeNameById: ReadonlyMap<string, string>;
  onToggleOpen: () => void;
  onEditShift: (shift: WeekTemplateShift) => void;
}

function DroppableStudioCell({
  dayOfWeek,
  service,
  isOpen,
  shifts,
  rolesMap,
  employeeNameById,
  onToggleOpen,
  onEditShift,
}: DroppableStudioCellProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `studio_cell_${dayOfWeek}_${service}`,
    data: { dayOfWeek, service },
  });

  return (
    <td
      ref={setNodeRef}
      className={`border-r border-b border-border p-1.5 align-top min-w-[120px] transition-colors ${
        !isOpen
          ? "bg-subtle/70"
          : isOver
            ? "bg-accent/15 ring-2 ring-inset ring-accent/50"
            : "bg-surface/40"
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1.5">
        <span className="text-[10px] font-medium text-fg-muted">
          {isOpen
            ? `${shifts.length} poste${shifts.length > 1 ? "s" : ""}`
            : "Fermé"}
        </span>
        <button
          type="button"
          onClick={onToggleOpen}
          title={
            isOpen
              ? "Fermer ce service dans ce modèle"
              : "Ouvrir ce service dans ce modèle"
          }
          aria-label={
            isOpen
              ? `Fermer ${DAYS[dayOfWeek]?.label} ${service}`
              : `Ouvrir ${DAYS[dayOfWeek]?.label} ${service}`
          }
          className={`p-1 rounded transition-colors ${
            isOpen
              ? "text-fg-muted hover:text-fg hover:bg-hover"
              : "text-rose-500 bg-rose-500/10 hover:bg-rose-500/20"
          }`}
        >
          {isOpen ? (
            <LockOpen className="w-3 h-3" />
          ) : (
            <Lock className="w-3 h-3" />
          )}
        </button>
      </div>

      {isOpen ? (
        <div className="space-y-1 min-h-[56px]">
          {shifts.map((shift) => (
            <GridTemplateShiftCard
              key={shift.id}
              shift={shift}
              role={rolesMap[shift.roleId]}
              employeeLabel={
                shift.employeeId
                  ? (employeeNameById.get(shift.employeeId) ?? "Équipier")
                  : null
              }
              onEdit={() => onEditShift(shift)}
            />
          ))}
          {shifts.length === 0 && (
            <div className="h-[52px] rounded-md border border-dashed border-border/70 flex items-center justify-center text-[10px] text-fg-muted/70 text-center px-1">
              Déposer ici
            </div>
          )}
        </div>
      ) : (
        <div className="h-[52px] flex items-center justify-center text-[10px] italic text-fg-muted/60">
          Service fermé
        </div>
      )}
    </td>
  );
}

export function TemplateStudioView({
  db,
  activeServices,
  rolesMap,
  salleRoles,
  cuisineRoles,
  weekShifts,
  onUpsertTemplate,
  onSaveFromCurrentWeek,
  onDuplicateTemplate,
  onSetDefaultTemplate,
  onDeleteTemplate,
}: TemplateStudioViewProps) {
  const templates = useMemo(() => db.weekTemplates ?? [], [db.weekTemplates]);
  const [selectedId, setSelectedId] = useState<string | null>(
    templates[0]?.id ?? null,
  );
  const [editingShift, setEditingShift] = useState<WeekTemplateShift | null>(
    null,
  );
  const [activeDrag, setActiveDrag] = useState<StudioDragPayload | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0] ?? null,
    [templates, selectedId],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const employeeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const emp of db.employees) {
      map.set(emp.id, `${emp.firstName} ${emp.lastName.charAt(0)}.`.trim());
    }
    return map;
  }, [db.employees]);

  const contractCapacity = useMemo(
    () =>
      Math.round(
        db.employees
          .filter((e) => e.active && e.status === "CONTRACT")
          .reduce((sum, e) => sum + (e.weeklyContractHours ?? 0), 0) * 10,
      ) / 10,
    [db.employees],
  );

  const templateHours = useMemo(() => {
    if (!selectedTemplate) return 0;
    return getWeekTemplateTotalHours(
      selectedTemplate,
      db.settings.enableMealBreak,
      db.settings.defaultBreakMinutes,
      activeServices,
      db.settings,
    );
  }, [selectedTemplate, db.settings, activeServices]);

  const deltaHours = Math.round((templateHours - contractCapacity) * 10) / 10;

  const workedWeekShiftCount = useMemo(
    () => weekShifts.filter((s) => s.status === "WORKED").length,
    [weekShifts],
  );

  const getDefaultTimes = (
    dayOfWeek: number,
    service: ServiceType,
  ): { startTime: string; endTime: string } => {
    const cfg = db.settings.scheduleConfig.find(
      (c) => c.dayOfWeek === dayOfWeek && c.service === service,
    );
    if (cfg) return { startTime: cfg.startTime, endTime: cfg.endTime };
    return service === "MIDI"
      ? {
          startTime: db.settings.defaultMidiStart,
          endTime: db.settings.defaultMidiEnd,
        }
      : {
          startTime: db.settings.defaultSoirStart,
          endTime: db.settings.defaultSoirEnd,
        };
  };

  const handleCreateBlank = (): void => {
    const colorIdx = templates.length % TEMPLATE_COLOR_PALETTE.length;
    const created: WeekTemplate = {
      id: generateId("wtpl"),
      name: `Nouveau modèle ${templates.length + 1}`,
      color: TEMPLATE_COLOR_PALETTE[colorIdx],
      isDefault: templates.length === 0,
      openSlots: buildAllOpenSlots(),
      createdAt: new Date().toISOString(),
      shifts: [],
    };
    onUpsertTemplate(created);
    setSelectedId(created.id);
  };

  const handleImportCurrentWeek = (): void => {
    const created = onSaveFromCurrentWeek(
      `Semaine importée ${templates.length + 1}`,
    );
    if (created) setSelectedId(created.id);
  };

  const updateSelected = (
    updater: (tpl: WeekTemplate) => WeekTemplate,
  ): void => {
    if (!selectedTemplate) return;
    onUpsertTemplate(updater(selectedTemplate));
  };

  const handleToggleSlotOpen = (
    dayOfWeek: number,
    service: ServiceType,
  ): void => {
    updateSelected((tpl) => {
      const currentOpen = isTemplateSlotOpen(
        tpl,
        db.settings,
        dayOfWeek,
        service,
      );
      return {
        ...tpl,
        openSlots: {
          ...(tpl.openSlots ?? buildOpenSlotsFromSettings(db.settings)),
          [templateSlotKey(dayOfWeek, service)]: !currentOpen,
        },
      };
    });
  };

  const handleDragStart = (event: DragStartEvent): void => {
    const payload = event.active.data.current as StudioDragPayload | undefined;
    setActiveDrag(payload ?? null);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    setActiveDrag(null);
    if (!selectedTemplate || !event.over) return;
    const payload = event.active.data.current as StudioDragPayload | undefined;
    const target = event.over.data.current as
      { dayOfWeek: number; service: ServiceType } | undefined;
    if (!payload || !target) return;

    const { dayOfWeek, service } = target;
    const slotKey = templateSlotKey(dayOfWeek, service);

    // Automatically open the target slot if user drops a shift on it
    const ensureOpenSlots = (tpl: WeekTemplate): Record<string, boolean> => ({
      ...(tpl.openSlots ?? buildOpenSlotsFromSettings(db.settings)),
      [slotKey]: true,
    });

    if (payload.kind === "palette_role") {
      const times = getDefaultTimes(dayOfWeek, service);
      const newShift: WeekTemplateShift = {
        id: generateId("wtsh"),
        dayOfWeek,
        service,
        roleId: payload.role.id,
        department: payload.role.department,
        startTime: times.startTime,
        endTime: times.endTime,
        status: "WORKED",
      };
      updateSelected((tpl) => ({
        ...tpl,
        openSlots: ensureOpenSlots(tpl),
        shifts: [...tpl.shifts, newShift],
      }));
      return;
    }

    if (payload.kind === "palette_shift_template") {
      const st = payload.shiftTemplate;
      const role =
        (st.roleId ? rolesMap[st.roleId] : undefined) ??
        salleRoles[0] ??
        cuisineRoles[0];
      if (!role) return;
      const newShift: WeekTemplateShift = {
        id: generateId("wtsh"),
        dayOfWeek,
        service,
        roleId: role.id,
        department: role.department,
        startTime: st.startTime,
        endTime: st.endTime,
        status: "WORKED",
      };
      if (st.breakMinutes !== undefined) {
        newShift.breakMinutes = st.breakMinutes;
      }
      updateSelected((tpl) => ({
        ...tpl,
        openSlots: ensureOpenSlots(tpl),
        shifts: [...tpl.shifts, newShift],
      }));
      return;
    }

    if (payload.kind === "grid_shift") {
      const moved = payload.shift;
      if (moved.dayOfWeek === dayOfWeek && moved.service === service) return;
      const serviceChanged = moved.service !== service;
      const times = serviceChanged
        ? getDefaultTimes(dayOfWeek, service)
        : { startTime: moved.startTime, endTime: moved.endTime };

      updateSelected((tpl) => ({
        ...tpl,
        openSlots: ensureOpenSlots(tpl),
        shifts: tpl.shifts.map((s) =>
          s.id === moved.id
            ? {
                ...s,
                dayOfWeek,
                service,
                startTime: times.startTime,
                endTime: times.endTime,
              }
            : s,
        ),
      }));
    }
  };

  const handleSaveEditedShift = (updated: WeekTemplateShift): void => {
    updateSelected((tpl) => ({
      ...tpl,
      shifts: tpl.shifts.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDuplicateShift = (shift: WeekTemplateShift): void => {
    const copy: WeekTemplateShift = {
      ...shift,
      id: generateId("wtsh"),
    };
    delete copy.employeeId;
    updateSelected((tpl) => ({
      ...tpl,
      shifts: [...tpl.shifts, copy],
    }));
  };

  const handleDeleteShift = (shiftId: string): void => {
    updateSelected((tpl) => ({
      ...tpl,
      shifts: tpl.shifts.filter((s) => s.id !== shiftId),
    }));
  };

  return (
    <div className="space-y-4">
      {/* Template selector strip */}
      <div className="rp-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {templates.map((tpl) => {
            const isSelected = selectedTemplate?.id === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedId(tpl.id);
                  setConfirmDeleteId(null);
                }}
                className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isSelected
                    ? "border-accent bg-accent/15 text-fg"
                    : "border-border bg-surface text-fg-secondary hover:bg-hover"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: tpl.color }}
                />
                <span>{tpl.name}</span>
                {tpl.isDefault && (
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCreateBlank}
            className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau modèle vierge
          </button>
          <button
            type="button"
            onClick={handleImportCurrentWeek}
            disabled={workedWeekShiftCount === 0}
            title={
              workedWeekShiftCount === 0
                ? "Aucun créneau sur la semaine courante du planning"
                : "Créer un modèle à partir de la semaine affichée dans le planning"
            }
            className="h-8 px-3 rounded-lg border border-border bg-surface hover:bg-hover disabled:opacity-40 text-xs font-medium text-fg-secondary flex items-center gap-1.5 transition-colors"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Importer semaine active
          </button>
        </div>
      </div>

      {selectedTemplate && (
        <>
          {/* Selected template metadata + live capacity summary */}
          <div className="rp-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <input
                type="text"
                aria-label="Nom du modèle"
                value={selectedTemplate.name}
                onChange={(e) =>
                  updateSelected((tpl) => ({ ...tpl, name: e.target.value }))
                }
                className="h-9 px-3 rounded-lg bg-subtle border border-border text-sm font-bold text-fg focus:outline-none focus:ring-2 focus:ring-accent/40 w-56"
              />
              <input
                type="text"
                aria-label="Description du modèle"
                value={selectedTemplate.description ?? ""}
                onChange={(e) =>
                  updateSelected((tpl) => ({
                    ...tpl,
                    description: e.target.value || undefined,
                  }))
                }
                placeholder="Description (ex. Terrasse ouverte, 7j/7…)"
                className="h-9 px-3 rounded-lg bg-subtle border border-border text-xs text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40 flex-1 min-w-[180px]"
              />
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Couleur du modèle"
              >
                {TEMPLATE_COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateSelected((tpl) => ({ ...tpl, color: c }))
                    }
                    aria-label={`Choisir la couleur ${c}`}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform ${
                      selectedTemplate.color === c
                        ? "ring-2 ring-offset-2 ring-offset-surface ring-fg scale-110"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    {selectedTemplate.color === c && (
                      <Check className="w-3 h-3 text-white" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!selectedTemplate.isDefault && (
                <button
                  type="button"
                  onClick={() => onSetDefaultTemplate(selectedTemplate.id)}
                  className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  Définir par défaut
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const copy = onDuplicateTemplate(selectedTemplate.id);
                  if (copy) setSelectedId(copy.id);
                }}
                className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                Dupliquer
              </button>
              {!selectedTemplate.isDefault &&
                (confirmDeleteId === selectedTemplate.id ? (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30">
                    <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      Supprimer ?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-[11px] px-1.5 py-0.5 rounded text-fg-secondary hover:bg-hover"
                    >
                      Non
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTemplate(selectedTemplate.id);
                        setConfirmDeleteId(null);
                      }}
                      className="text-[11px] px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold"
                    >
                      Oui
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedTemplate.id)}
                    aria-label={`Supprimer le modèle ${selectedTemplate.name}`}
                    className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                ))}
            </div>
          </div>

          {/* Live capacity bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rp-card p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] text-fg-muted">
                  Volume horaire du modèle
                </div>
                <div className="text-sm font-bold text-fg">
                  {formatHours(templateHours)}{" "}
                  <span className="text-xs font-normal text-fg-muted">
                    ({selectedTemplate.shifts.length} créneaux)
                  </span>
                </div>
              </div>
            </div>
            <div className="rp-card p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] text-fg-muted">
                  Capacité contrats équipe
                </div>
                <div className="text-sm font-bold text-fg">
                  {formatHours(contractCapacity)} / sem.
                </div>
              </div>
            </div>
            <div
              className={`rp-card p-3 flex items-center justify-between ${
                deltaHours > 0
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-emerald-500/30 bg-emerald-500/5"
              }`}
            >
              <div>
                <div className="text-[11px] text-fg-muted">
                  {deltaHours > 0
                    ? "Extras / saisonniers à prévoir"
                    : "Marge contrats disponible"}
                </div>
                <div
                  className={`text-sm font-bold ${
                    deltaHours > 0
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {deltaHours > 0
                    ? `+${formatHours(deltaHours)} / sem.`
                    : `${formatHours(Math.abs(deltaHours))} / sem.`}
                </div>
              </div>
            </div>
          </div>

          {/* Drag-and-drop Studio: Palette + Grid */}
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <div className="grid grid-cols-1 xl:grid-cols-[240px_1fr] gap-4 items-start">
              {/* Left palette */}
              <aside className="rp-card p-3 space-y-4">
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-fg-muted mb-2">
                    Postes — Salle
                  </h3>
                  <div className="space-y-1.5">
                    {salleRoles.map((role) => (
                      <PaletteRoleChip key={role.id} role={role} />
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-fg-muted mb-2">
                    Postes — Cuisine
                  </h3>
                  <div className="space-y-1.5">
                    {cuisineRoles.map((role) => (
                      <PaletteRoleChip key={role.id} role={role} />
                    ))}
                  </div>
                </div>

                {(db.shiftTemplates ?? []).length > 0 && (
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-fg-muted mb-2">
                      Modèles de créneaux
                    </h3>
                    <div className="space-y-1.5">
                      {(db.shiftTemplates ?? []).map((st) => (
                        <PaletteShiftTemplateChip
                          key={st.id}
                          shiftTemplate={st}
                          role={st.roleId ? rolesMap[st.roleId] : undefined}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-fg-muted leading-relaxed pt-2 border-t border-border">
                  Glissez un poste ou un créneau sur la grille. Cliquez sur un
                  bloc posé pour ajuster ses horaires ou pré-assigner un
                  équipier.
                </p>
              </aside>

              {/* Right 7-day grid */}
              <div className="rp-card overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-subtle border-b border-border">
                      <th className="px-3 py-2.5 text-left text-xs font-bold text-fg-secondary w-24 border-r border-border">
                        Service
                      </th>
                      {DAYS.map((d) => (
                        <th
                          key={d.index}
                          className="px-2 py-2.5 text-left text-xs font-bold text-fg-secondary border-r border-border last:border-r-0"
                        >
                          {d.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeServices.map((srv) => (
                      <tr key={srv}>
                        <th
                          scope="row"
                          className="px-3 py-2.5 text-left text-xs font-bold text-fg border-r border-b border-border bg-subtle/40 align-top"
                        >
                          <div className="flex items-center gap-1.5">
                            {srv === "MIDI" ? (
                              <Sun className="w-3.5 h-3.5 text-amber-500" />
                            ) : (
                              <Moon className="w-3.5 h-3.5 text-accent" />
                            )}
                            <span>
                              {formatServiceLabel(
                                srv,
                                db.settings.operationMode,
                              )}
                            </span>
                          </div>
                        </th>
                        {DAYS.map((d) => {
                          const isOpen = isTemplateSlotOpen(
                            selectedTemplate,
                            db.settings,
                            d.index,
                            srv,
                          );
                          const cellShifts = selectedTemplate.shifts.filter(
                            (s) => s.dayOfWeek === d.index && s.service === srv,
                          );
                          return (
                            <DroppableStudioCell
                              key={`${d.index}_${srv}`}
                              dayOfWeek={d.index}
                              service={srv}
                              isOpen={isOpen}
                              shifts={cellShifts}
                              rolesMap={rolesMap}
                              employeeNameById={employeeNameById}
                              onToggleOpen={() =>
                                handleToggleSlotOpen(d.index, srv)
                              }
                              onEditShift={setEditingShift}
                            />
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <DragOverlay>
              {activeDrag && (
                <div className="px-3 py-1.5 rounded-lg bg-surface border-2 border-accent shadow-xl text-xs font-semibold text-fg">
                  {activeDrag.kind === "palette_role" && activeDrag.role.name}
                  {activeDrag.kind === "palette_shift_template" &&
                    activeDrag.shiftTemplate.name}
                  {activeDrag.kind === "grid_shift" &&
                    (rolesMap[activeDrag.shift.roleId]?.name ?? "Créneau")}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        </>
      )}

      {editingShift && (
        <TemplateShiftEditorModal
          shift={editingShift}
          roles={db.roles}
          employees={db.employees}
          operationMode={db.settings.operationMode}
          enableMealBreak={db.settings.enableMealBreak}
          defaultBreakMinutes={db.settings.defaultBreakMinutes}
          onSave={handleSaveEditedShift}
          onDuplicate={handleDuplicateShift}
          onDelete={handleDeleteShift}
          onClose={() => setEditingShift(null)}
        />
      )}
    </div>
  );
}
