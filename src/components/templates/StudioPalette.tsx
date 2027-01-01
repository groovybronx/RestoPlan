import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import {
  FALLBACK_ROLE_COLOR,
  getRoleCardTintStyle,
} from "../../styles/palette";
import type {
  OperationMode,
  Role,
  RolesMap,
  ShiftTemplate,
  WeekTemplateShift,
} from "../../types";
import { formatServiceLabel } from "../../utils/time";

export type StudioDragPayload =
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
  operationMode: OperationMode;
}

function PaletteShiftTemplateChip({
  shiftTemplate,
  role,
  operationMode,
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
        <span>{formatServiceLabel(shiftTemplate.service, operationMode)}</span>
        <span>·</span>
        <span>
          {shiftTemplate.startTime}–{shiftTemplate.endTime}
        </span>
      </div>
    </div>
  );
}

interface StudioPaletteProps {
  salleRoles: Role[];
  cuisineRoles: Role[];
  shiftTemplates: ShiftTemplate[];
  rolesMap: RolesMap;
  operationMode: OperationMode;
}

export function StudioPalette({
  salleRoles,
  cuisineRoles,
  shiftTemplates,
  rolesMap,
  operationMode,
}: StudioPaletteProps) {
  return (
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

      {shiftTemplates.length > 0 && (
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-fg-muted mb-2">
            Modèles de créneaux
          </h3>
          <div className="space-y-1.5">
            {shiftTemplates.map((st) => (
              <PaletteShiftTemplateChip
                key={st.id}
                shiftTemplate={st}
                role={st.roleId ? rolesMap[st.roleId] : undefined}
                operationMode={operationMode}
              />
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] text-fg-muted leading-relaxed pt-2 border-t border-border">
        Glissez un poste ou un créneau sur la grille. Sélectionnez plusieurs
        jours dans l&apos;en-tête pour l&apos;appliquer sur plusieurs colonnes
        d&apos;un seul geste. Cliquez sur un bloc posé pour ajuster ses horaires
        ou pré-assigner un équipier.
      </p>
    </aside>
  );
}
