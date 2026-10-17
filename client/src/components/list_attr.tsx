import { useState } from "react";
import { BiX } from "react-icons/bi";
import "./list_attr.css";
type Option = {
  value: string;
  label: string;
};

type ListAttrProps = {
  label: string;
  values: string[];
  inputType?: "text" | "select";
  options?: Option[];
  placeholder?: string;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
};

export default function ListAttr({
  label,
  values,
  inputType = "text",
  options = [],
  placeholder = "",
  onAdd,
  onRemove,
}: ListAttrProps) {
  const [inputValue, setInputValue] = useState("");

  function handleAdd() {
    const cleanedValue = inputValue.trim();

    if (!cleanedValue) return;

    onAdd(cleanedValue);
    setInputValue("");
  }

  const visibleValues = values.filter((value) => value.trim() !== "");

  function handleEnterKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAdd();
    }
  }

  return (
    <div className="list-attr">
      <div className="list-input-row">
        {inputType === "select" ? (
          <select
            className="form-select list-control"
            aria-label={label}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          >
            <option value="">{label} — Randomize</option>

            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            className="form-input list-control"
            aria-label={label}
            type="text"
            maxLength={120}
            onKeyDown={handleEnterKey}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={placeholder}
          />
        )}

        <button
          type="button"
          className="button add-small-button"
          onClick={handleAdd}
        >
          Add
        </button>
      </div>

      <div className="list-header">{label}s</div>

      <div className={`list-items${visibleValues.length > 3 ? " is-scrollable" : ""}`}>
        {visibleValues.length === 0 ? (
          <p className="list-empty">No {label.toLowerCase()}s added.</p>
        ) : (
          visibleValues.map((value, index) => (
            <div className="list-row" key={`${value}-${index}`}>
              <span className="list-item">{value}</span>

              <button
                type="button"
                className="x-button"
                onClick={() => onRemove(index)}
              >
                <BiX className="xicon" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
