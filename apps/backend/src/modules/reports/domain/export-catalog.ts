import type { ExportDefinition, ExportKind } from "./entities/export.entity";

const period = { label: "Periodo", parameter: "from, to", description: "Primer y último día del periodo, en formato AAAA-MM-DD y hora de Colombia. Sin fechas se exportan los últimos 30 días; el máximo es de 186 días." };
const activity = { label: "Actividad", parameter: "activityId", description: "Limita la exportación a una actividad." };

export const reservationStatusNames: Record<string, string> = {
  pending_training_approval: "En espera de aprobación de capacitación",
  pending_spot_availability: "En espera de cupo",
  pending_approval: "En espera de aprobación",
  confirmed: "Confirmada",
  in_progress: "En curso",
  completed: "Completada",
  no_show: "Inasistencia",
  cancelled_by_user: "Cancelada por el usuario",
  cancelled_by_lab: "Cancelada por el laboratorio",
  rejected: "Rechazada",
  expired: "Vencida",
};

export const lateEventTypeNames = { late_cancellation: "Cancelación tardía", late_reschedule: "Reprogramación tardía" } as const;
export const followUpStatusNames = { active: "Activa", exhausted: "Agotada" } as const;

// Text used in a cell when a figure cannot be computed because there is no evidence (never 0).
export const NO_DATA = "Sin datos";

export const exportCatalog: ExportDefinition[] = [
  {
    kind: "reservations",
    title: "Reservas",
    description: "Una fila por reserva de una franja del periodo, con la persona que la hizo.",
    filename: "reservas",
    personalData: true,
    filters: [period, activity, { label: "Estado de la reserva", parameter: "status", description: "Limita la exportación a un estado de reserva." }],
    columns: [
      { header: "Referencia", description: "Código de la reserva." },
      { header: "Fecha", description: "Día de la franja (AAAA-MM-DD)." },
      { header: "Hora de inicio", description: "Hora en que empieza la franja (HH:MM)." },
      { header: "Hora de fin", description: "Hora en que termina la franja (HH:MM)." },
      { header: "Actividad", description: "Nombre de la actividad reservada." },
      { header: "Versión de reglas", description: "Versión de las reglas de la actividad con la que se hizo la reserva." },
      { header: "Estado", description: "Estado actual de la reserva." },
      { header: "Nombre", description: "Nombre de quien hizo la reserva (dato personal)." },
      { header: "Correo institucional", description: "Correo de quien hizo la reserva (dato personal)." },
      { header: "Asistentes registrados", description: "Personas indicadas al reservar." },
      { header: "Asistentes presentes", description: "Personas que se registraron como presentes; vacío si aún no se registró la asistencia." },
      { header: "Creada el", description: "Fecha y hora en que se hizo la reserva (AAAA-MM-DD HH:MM, hora de Colombia)." },
    ],
  },
  {
    kind: "occupancy",
    title: "Ocupación",
    description: "Una fila por franja del periodo, con el aforo reservado y el verificado.",
    filename: "ocupacion",
    personalData: false,
    filters: [period, activity],
    columns: [
      { header: "Fecha", description: "Día de la franja (AAAA-MM-DD)." },
      { header: "Hora de inicio", description: "Hora en que empieza la franja (HH:MM)." },
      { header: "Hora de fin", description: "Hora en que termina la franja (HH:MM)." },
      { header: "Actividades", description: "Actividades que comparten la franja, separadas por coma." },
      { header: "Estado de la franja", description: "«Próxima» si aún no termina y «Terminada» si ya terminó." },
      { header: "Asistentes reservados", description: "Personas con reserva confirmada." },
      { header: "Aforo reservado (%)", description: "Asistentes reservados ÷ capacidad del laboratorio × 100." },
      { header: "Asistentes verificados", description: "Personas registradas como presentes; «Sin datos» si la franja no terminó o falta registrar asistencia." },
      { header: "Aforo verificado (%)", description: "Asistentes verificados ÷ capacidad del laboratorio × 100; «Sin datos» si no hay evidencia completa." },
      { header: "Reservas sin verificar", description: "Reservas confirmadas de la franja cuya asistencia no se registró." },
    ],
  },
  {
    kind: "no-show",
    title: "Inasistencia",
    description: "Una fila por actividad y periodo, más una fila con el total de cada periodo.",
    filename: "inasistencia",
    personalData: false,
    filters: [period, { label: "Periodo de comparación", parameter: "compareFrom, compareTo", description: "Periodo con el que se compara; si se indica, aparece en el archivo como «Comparación»." }, activity],
    columns: [
      { header: "Periodo", description: "«Base» o «Comparación»." },
      { header: "Desde", description: "Primer día del periodo (AAAA-MM-DD)." },
      { header: "Hasta", description: "Último día del periodo (AAAA-MM-DD)." },
      { header: "Actividad", description: "Nombre de la actividad, o «Todas las actividades» en la fila del total." },
      { header: "Asistió", description: "Reservas con al menos una persona presente." },
      { header: "No asistió", description: "Reservas con inasistencia confirmada por el administrador." },
      { header: "Sin registrar", description: "Reservas de franjas terminadas sin asistencia registrada; no entran en la tasa." },
      { header: "Tasa de inasistencia (%)", description: "No asistió ÷ (Asistió + No asistió) × 100; «Sin datos» si ninguna reserva tiene resultado registrado." },
    ],
  },
  {
    kind: "demand",
    title: "Demanda por actividad",
    description: "Una fila por actividad, con sus reservas y las solicitudes de lista de espera separadas por causa.",
    filename: "demanda",
    personalData: false,
    filters: [period, activity],
    columns: [
      { header: "Puesto", description: "Posición por número de reservas; las actividades empatadas comparten puesto." },
      { header: "Actividad", description: "Nombre de la actividad." },
      { header: "Reservas", description: "Confirmadas + en espera de aprobación + sin aprobar." },
      { header: "Confirmadas", description: "Reservas confirmadas, en curso, completadas o con inasistencia." },
      { header: "En espera de aprobación", description: "Reservas que aún necesitan aprobación." },
      { header: "Sin aprobar", description: "Reservas rechazadas o cuya aprobación venció." },
      { header: "Participación (%)", description: "Reservas de la actividad ÷ reservas del periodo × 100; «Sin datos» si el periodo no tiene reservas." },
      { header: "Lista de espera por falta de cupo", description: "Solicitudes sin atender porque la franja no tenía cupo." },
      { header: "Lista de espera por mínimo no alcanzado", description: "Solicitudes sin atender porque el grupo no alcanzó el mínimo. No se suma con la columna anterior." },
    ],
  },
  {
    kind: "late-events",
    title: "Cancelaciones y reprogramaciones tardías",
    description: "Una fila por evento del periodo, con la persona que lo hizo.",
    filename: "incumplimientos-tardios",
    personalData: true,
    filters: [period, { label: "Tipo", parameter: "type", description: "Cancelación tardía o reprogramación tardía." }, { label: "Usuario", parameter: "user", description: "Texto buscado en el nombre o el correo." }, { label: "Versión de reglas", parameter: "ruleVersion", description: "Versión de reglas con la que se hizo la reserva." }],
    columns: [
      { header: "Fecha y hora", description: "Momento del evento (AAAA-MM-DD HH:MM, hora de Colombia)." },
      { header: "Tipo", description: "«Cancelación tardía» o «Reprogramación tardía»." },
      { header: "Nombre", description: "Nombre de la persona (dato personal)." },
      { header: "Correo institucional", description: "Correo de la persona (dato personal)." },
      { header: "Reserva", description: "Código de la reserva." },
      { header: "Actividad", description: "Actividad de la reserva." },
      { header: "Versión de reglas", description: "Versión de las reglas con la que se hizo la reserva; vacío si no se puede determinar." },
    ],
  },
  {
    kind: "follow-up-users",
    title: "Usuarios con nota de seguimiento",
    description: "Una fila por usuario con nota, con su estado y el origen de la nota.",
    filename: "usuarios-con-nota",
    personalData: true,
    filters: [{ label: "Estado de la nota", parameter: "status", description: "Activa o agotada." }, { label: "Usuario", parameter: "user", description: "Texto buscado en el nombre o el correo." }],
    columns: [
      { header: "Nombre", description: "Nombre de la persona (dato personal)." },
      { header: "Correo institucional", description: "Correo de la persona (dato personal)." },
      { header: "Estado de la nota", description: "«Activa» mientras le queden revisiones y «Agotada» cuando ya las usó todas." },
      { header: "Revisiones restantes", description: "Revisiones de reservas futuras que la nota todavía exige." },
      { header: "Nota creada el", description: "Fecha en que se creó la nota (AAAA-MM-DD)." },
      { header: "Cancelaciones tardías", description: "Cancelaciones tardías que originaron la nota." },
      { header: "Reprogramaciones tardías", description: "Reprogramaciones tardías que originaron la nota." },
      { header: "Inasistencias", description: "Inasistencias confirmadas que originaron la nota." },
    ],
  },
];

// How every file is written, so the person opening it knows what to expect.
export const exportFormat = {
  extension: "csv",
  encoding: "UTF-8 con marca de orden de bytes, para que Excel lea bien las tildes y la «ñ».",
  separator: "Punto y coma (;), el separador de listas de Excel en español.",
  decimals: "Punto decimal (por ejemplo, 20.6).",
  dates: "Fechas AAAA-MM-DD y horas HH:MM, en hora de Colombia (UTC-5).",
  missing: "«Sin datos» cuando una cifra no se puede calcular por falta de registros; nunca se escribe 0 en su lugar.",
  safety: "Los textos que empiezan con =, +, - o @ se escriben con un apóstrofo al inicio para que la hoja de cálculo no los ejecute como fórmula.",
};

export const definitionOf = (kind: ExportKind) => exportCatalog.find((definition) => definition.kind === kind)!;