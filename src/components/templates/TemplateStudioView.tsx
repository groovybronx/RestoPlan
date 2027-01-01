import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useMemo, useState } from "react";
import {
  buildAllOpenSlots,
  buildOpenSlotsFromSettings,
  getWeekTemplateTotalHours,
  isTemplateSlotOpen,
  TEMPLATE_COLOR_PALETTE,
  templateSlotKey,
} from "../../domain/weekTemplates";
import type {
  Database,
  Role,
  RolesMap,
  ServiceType,
  Shift,
  WeekTemplate,
  WeekTemplateShift,
} from "../../types";
import { generateId } from "../../utils/time";
import { StudioGrid } from "./StudioGrid";
import { type StudioDragPayload, StudioPalette } from "./StudioPalette";
import { StudioToolbar } from "./StudioToolbar";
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
  const [hoveredTarget, setHoveredTarget] = useState<{
    dayOfWeek: number;
    service: ServiceType;
  } | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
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

  const resolveTargetDays = (
    droppedDay: number,
    service: ServiceType,
    tpl: WeekTemplate,
  ): number[] => {
    const candidates = new Set<number>([droppedDay, ...selectedDays]);
    return Array.from(candidates)
      .filter(
        (day) =>
          day === droppedDay ||
          isTemplateSlotOpen(tpl, db.settings, day, service),
      )
      .sort((a, b) => a - b);
  };

  const handleToggleDay = (dayOfWeek: number): void => {
    setSelectedDays((prev) =>
      prev.includes(dayOfWeek)
        ? prev.filter((d) => d !== dayOfWeek)
        : [...prev, dayOfWeek].sort((a, b) => a - b),
    );
  };

  const isPaletteDrag =
    activeDrag?.kind === "palette_role" ||
    activeDrag?.kind === "palette_shift_template";

  const previewTargetDays = useMemo(() => {
    if (!selectedTemplate || !isPaletteDrag || !hoveredTarget) return [];
    const candidates = new Set<number>([
      hoveredTarget.dayOfWeek,
      ...selectedDays,
    ]);
    return Array.from(candidates)
      .filter(
        (day) =>
          day === hoveredTarget.dayOfWeek ||
          isTemplateSlotOpen(
            selectedTemplate,
            db.settings,
            day,
            hoveredTarget.service,
          ),
      )
      .sort((a, b) => a - b);
  }, [
    selectedTemplate,
    isPaletteDrag,
    hoveredTarget,
    selectedDays,
    db.settings,
  ]);

  const handleDragStart = (event: DragStartEvent): void => {
    const payload = event.active.data.current as StudioDragPayload | undefined;
    setActiveDrag(payload ?? null);
    setHoveredTarget(null);
  };

  const handleDragOver = (event: DragOverEvent): void => {
    const target = event.over?.data.current as
      { dayOfWeek: number; service: ServiceType } | undefined;
    if (!target) {
      setHoveredTarget(null);
      return;
    }
    setHoveredTarget((prev) =>
      prev &&
      prev.dayOfWeek === target.dayOfWeek &&
      prev.service === target.service
        ? prev
        : target,
    );
  };

  const handleDragCancel = (): void => {
    setActiveDrag(null);
    setHoveredTarget(null);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    setActiveDrag(null);
    setHoveredTarget(null);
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
      const targetDays = resolveTargetDays(
        dayOfWeek,
        service,
        selectedTemplate,
      );
      const newShifts: WeekTemplateShift[] = targetDays.map((day) => {
        const times = getDefaultTimes(day, service);
        return {
          id: generateId("wtsh"),
          dayOfWeek: day,
          service,
          roleId: payload.role.id,
          department: payload.role.department,
          startTime: times.startTime,
          endTime: times.endTime,
          status: "WORKED",
        };
      });
      updateSelected((tpl) => ({
        ...tpl,
        openSlots: ensureOpenSlots(tpl),
        shifts: [...tpl.shifts, ...newShifts],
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
      const targetDays = resolveTargetDays(
        dayOfWeek,
        service,
        selectedTemplate,
      );
      const newShifts: WeekTemplateShift[] = targetDays.map((day) => {
        const shift: WeekTemplateShift = {
          id: generateId("wtsh"),
          dayOfWeek: day,
          service,
          roleId: role.id,
          department: role.department,
          startTime: st.startTime,
          endTime: st.endTime,
          status: "WORKED",
        };
        if (st.breakMinutes !== undefined) {
          shift.breakMinutes = st.breakMinutes;
        }
        return shift;
      });
      updateSelected((tpl) => ({
        ...tpl,
        openSlots: ensureOpenSlots(tpl),
        shifts: [...tpl.shifts, ...newShifts],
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
      <StudioToolbar
        templates={templates}
        selectedTemplate={selectedTemplate}
        confirmDeleteId={confirmDeleteId}
        workedWeekShiftCount={workedWeekShiftCount}
        templateHours={templateHours}
        contractCapacity={contractCapacity}
        deltaHours={deltaHours}
        onSelectTemplate={(id) => {
          setSelectedId(id);
          setConfirmDeleteId(null);
        }}
        onCreateBlank={handleCreateBlank}
        onImportCurrentWeek={handleImportCurrentWeek}
        onUpdateSelected={updateSelected}
        onSetDefaultTemplate={onSetDefaultTemplate}
        onDuplicateTemplate={(id) => {
          const copy = onDuplicateTemplate(id);
          if (copy) setSelectedId(copy.id);
        }}
        onRequestDelete={setConfirmDeleteId}
        onConfirmDelete={(id) => {
          onDeleteTemplate(id);
          setConfirmDeleteId(null);
        }}
      />

      {selectedTemplate && (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragCancel={handleDragCancel}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 xl:grid-cols-[240px_1fr] gap-4 items-start">
            <StudioPalette
              salleRoles={salleRoles}
              cuisineRoles={cuisineRoles}
              shiftTemplates={db.shiftTemplates ?? []}
              rolesMap={rolesMap}
              operationMode={db.settings.operationMode}
            />
            <StudioGrid
              selectedTemplate={selectedTemplate}
              settings={db.settings}
              activeServices={activeServices}
              rolesMap={rolesMap}
              employeeNameById={employeeNameById}
              selectedDays={selectedDays}
              previewService={
                isPaletteDrag ? (hoveredTarget?.service ?? null) : null
              }
              previewTargetDays={previewTargetDays}
              onToggleDay={handleToggleDay}
              onSetSelectedDays={setSelectedDays}
              onToggleSlotOpen={handleToggleSlotOpen}
              onEditShift={setEditingShift}
            />
          </div>

          <DragOverlay>
            {activeDrag && (
              <div className="px-3 py-1.5 rounded-lg bg-surface border-2 border-accent shadow-xl text-xs font-semibold text-fg flex items-center gap-1.5">
                <span>
                  {activeDrag.kind === "palette_role" && activeDrag.role.name}
                  {activeDrag.kind === "palette_shift_template" &&
                    activeDrag.shiftTemplate.name}
                  {activeDrag.kind === "grid_shift" &&
                    (rolesMap[activeDrag.shift.roleId]?.name ?? "Créneau")}
                </span>
                {isPaletteDrag && previewTargetDays.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-accent text-on-solid text-[10px] font-bold leading-none tabular-nums">
                    ×{previewTargetDays.length}
                  </span>
                )}
              </div>
            )}
          </DragOverlay>
        </DndContext>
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
