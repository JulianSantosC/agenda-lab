export interface ReviewLaboratory {
  id: string;
  name: string;
}

export function ReviewLaboratorySelector({ laboratories, value, onChange }: {
  laboratories: ReviewLaboratory[];
  value: string;
  onChange: (laboratoryId: string) => void;
}) {
  if (laboratories.length === 1) return <p>{laboratories[0].name}</p>;

  return <label className="review-lab">Laboratorio
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {laboratories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
    </select>
  </label>;
}
