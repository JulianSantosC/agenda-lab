import type { CSSProperties } from "react";

export interface WeeklyBlock { days: number[]; start: number; end: number }
export interface DateException { date: string; reason: string }
export interface Schedule { revision: number; ruleRevision: number; durationMinutes: number; blocks: WeeklyBlock[]; exceptions: DateException[] }
export interface Activity { id: string; name: string; maxAttendees: number; active: boolean }
export interface ScheduleProblem { block: number; message: string; overlap?: number; days?: number[] }

export const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const shortDays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function clockDigits(minutes: number) {
  return `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
}

export function clock(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const time = clockDigits(minutes);
  return `${time} ${hour === 12 && minutes === 720 ? "m." : hour < 12 || hour === 24 ? "a. m." : "p. m."}`;
}

const dateFormat = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", dateStyle: "full" });
const monthFormat = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", month: "long", year: "numeric" });

export function formatDate(date: string) {
  return dateFormat.format(new Date(date + "T12:00:00Z"));
}

export function dateOffset(date: string, offset: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export function monday(date: string) {
  return dateOffset(date, -((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7));
}

function weekLabel(week: string) {
  const end = dateOffset(week, 6);
  const first = new Date(week + "T12:00:00Z");
  const last = new Date(end + "T12:00:00Z");
  return first.getUTCMonth() === last.getUTCMonth()
    ? `${first.getUTCDate()} – ${last.getUTCDate()} de ${monthFormat.format(last)}`
    : `${first.getUTCDate()} de ${monthFormat.format(first)} – ${last.getUTCDate()} de ${monthFormat.format(last)}`;
}

export function findProblems(blocks: WeeklyBlock[], duration: number) {
  const problems: ScheduleProblem[] = [];
  blocks.forEach((block, index) => {
    if (!block.days.length) {
      problems.push({ block: index, message: "Seleccione al menos un día." });
    }
    if (!Number.isInteger(block.start) || !Number.isInteger(block.end) || block.end <= block.start || block.end - block.start < duration) {
      problems.push({ block: index, message: block.end - block.start < duration && block.end > block.start
        ? "El rango horario o la duración no son válidos. El bloque debe admitir al menos una franja."
        : "El rango horario o la duración no son válidos. La hora de fin debe ser posterior a la de inicio." });
      return;
    }
    blocks.slice(0, index).forEach((other, previous) => {
      const days = block.days.filter((day) => other.days.includes(day));
      if (days.length && block.start < other.end && block.end > other.start && other.end - other.start >= duration) {
        problems.push({ block: index, overlap: previous, days,
          message: `Existe un cruce de horarios en los bloques de la actividad. El ${dayNames[days[0] - 1].toLowerCase()}, ${clock(block.start)} – ${clock(block.end)} se cruza con ${clock(other.start)} – ${clock(other.end)}` });
      }
    });
  });
  return problems;
}

export function ScheduleCalendar({ activity, schedule, week, changeWeek, problems, showExceptions }:
  { activity: Activity; schedule: Schedule; week: string; changeWeek: (week: string) => void; problems: ScheduleProblem[]; showExceptions: boolean }) {
  const { blocks, exceptions, durationMinutes: duration } = schedule;
  const start = Math.min(420, ...blocks.filter(({ start }) => start >= 0).map(({ start }) => Math.floor(start / 60) * 60));
  const end = Math.max(1140, ...blocks.filter(({ end }) => end > 0).map(({ end }) => Math.ceil(end / 60) * 60));
  const hours = Array.from({ length: (end - start) / 60 }, (_, index) => start + index * 60);
  const position = (from: number, to: number): CSSProperties => ({
    top: `${(from - start) * 100 / (end - start)}%`, height: `${(to - from) * 100 / (end - start)}%`,
  });
  const dates = dayNames.map((name, index) => ({ name, date: dateOffset(week, index) }));
  const weekHasException = dates.some(({ date }) => exceptions.some((entry) => entry.date === date));

  return <section className="schedule-panel" aria-labelledby="schedule-preview">
    <div className="schedule-preview-header">
      <div>
        <h2 id="schedule-preview">{problems.length ? "Vista del problema en el calendario" : showExceptions
          ? "Efecto de las excepciones en el calendario" : "Vista previa: así verán los estudiantes las franjas"}</h2>
        <p className="catalog-muted">{problems.length
          ? problems.map((problem) => `Bloque ${problem.block + 1}. ${problem.message}`).join(" ")
          : showExceptions ? "En las fechas marcadas no se generan franjas. El resto de la semana mantiene el horario habitual."
            : "Cada franja se genera con la duración de la actividad. La vista previa se actualiza al cambiar los bloques."}</p>
      </div>
      <div className="schedule-week">
        <button type="button" className="schedule-icon-button" aria-label="Semana anterior" onClick={() => changeWeek(dateOffset(week, -7))}>‹</button>
        <span aria-live="polite">{weekLabel(week)}</span>
        <button type="button" className="schedule-icon-button" aria-label="Semana siguiente" onClick={() => changeWeek(dateOffset(week, 7))}>›</button>
      </div>
    </div>
    <ul className="schedule-legend">
      <li>Franja del horario</li>
      {weekHasException && <li className="schedule-legend-exception">Excepción por fecha</li>}
      {problems.some(({ overlap }) => overlap !== undefined) && <li className="schedule-legend-conflict">Cruce: no se puede guardar</li>}
      <li className="schedule-legend-empty">Sin horario</li>
    </ul>
    <div className="schedule-calendar">
      <div className="schedule-times" aria-hidden="true"><div />
        {hours.map((hour) => <span key={hour}>{clock(hour)}</span>)}
      </div>
      {dates.map(({ name, date }, index) => {
        const exception = exceptions.find((entry) => entry.date === date);
        const dayBlocks = blocks.map((block, blockIndex) => ({ ...block, blockIndex })).filter(({ days }) => days.includes(index + 1));
        return <section className="schedule-calendar-day" key={date} aria-label={formatDate(date)}>
          <h3><span>{shortDays[index]}</span><strong>{Number(date.slice(-2))}</strong><span className="schedule-mobile-day">{name}</span></h3>
          <div className="schedule-calendar-body" data-state={exception ? "exception" : dayBlocks.length ? "open" : "empty"}
            style={{ "--schedule-hours": hours.length } as CSSProperties}>
            {exception ? <p className="schedule-calendar-note schedule-exception-note"><strong>Excepción</strong>{exception.reason}</p>
              : !dayBlocks.length ? <p className="schedule-calendar-note">Sin horario</p>
              : dayBlocks.map(({ start, end, blockIndex }) => {
                if (problems.some((problem) => problem.block === blockIndex && problem.overlap === undefined)) {
                  return <p className="schedule-calendar-note" key={blockIndex}>Rango no válido</p>;
                }
                if (problems.some((problem) => problem.block === blockIndex && problem.days?.includes(index + 1))) {
                  return <div key={blockIndex} className="schedule-slot schedule-slot-conflict" style={position(start, end)}>
                    <strong>Cruce</strong><span>{clock(start)} – {clock(end)}</span>
                  </div>;
                }
                if (duration < 1) return null;
                return Array.from({ length: Math.floor((end - start) / duration) }, (_, slotIndex) => {
                  const slotStart = start + duration * slotIndex;
                  const slotEnd = slotStart + duration;
                  return <div key={slotStart} className="schedule-slot" style={position(slotStart, slotEnd)} tabIndex={duration < 60 ? 0 : undefined}>
                    <strong>
                      <span className="schedule-slot-short" aria-hidden="true">{clockDigits(slotStart)}–{clockDigits(slotEnd)}</span>
                      <span className="schedule-slot-long">{clock(slotStart)} – {clock(slotEnd)}</span>
                    </strong>
                    <span>{activity.name} · {activity.maxAttendees} cupos</span>
                  </div>;
                });
              })}
          </div>
        </section>;
      })}
    </div>
  </section>;
}
