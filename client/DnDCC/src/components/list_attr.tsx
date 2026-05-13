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
    <div className="list_attr">
      <div className="list_input_row">
        <label className="list_label">{label}:</label>

        {inputType === "select" ? (
          <select
            className="form_select list_control"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          >
            <option value="">Randomize</option>

            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            className="form_input list_control"
            type="text"
            onKeyDown={handleEnterKey}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={placeholder}
          />
        )}

        <button
          type="button"
          className="button add_small_button"
          onClick={handleAdd}
        >
          Add
        </button>
      </div>

      <div className="list_header">{label}s</div>

      <div className="list_items">
        {visibleValues.length === 0 ? (
          <p className="list_empty">No {label.toLowerCase()}s added.</p>
        ) : (
          visibleValues.map((value, index) => (
            <div className="list_row" key={`${value}-${index}`}>
              <span className="list_item">{value}</span>

              <button
                type="button"
                className="x_button"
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