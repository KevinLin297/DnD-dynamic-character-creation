import './SheetNavigation.css';

type Props<T extends string> = {
  label: string;
  sections: readonly T[];
  active: T;
  select: (section: T) => void;
};

export default function SheetNavigation<T extends string>({ label, sections, active, select }: Props<T>) {
  return <nav className="sheet-navigation" aria-label={label}>
    {sections.map(section => <button type="button" key={section}
      aria-pressed={active === section} onClick={() => select(section)}>
      {section}
    </button>)}
  </nav>;
}
