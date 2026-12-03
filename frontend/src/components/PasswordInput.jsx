import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const PasswordInput = ({ className = "", ...inputProps }) => {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="flex min-w-0 flex-1 items-center">
      <input
        {...inputProps}
        type={isVisible ? "text" : "password"}
        className={`${className} min-w-0 flex-1`}
      />
      <button
        type="button"
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        onClick={() => setIsVisible((visible) => !visible)}
        className="ml-2 inline-flex shrink-0 items-center justify-center rounded p-1 text-gray-500 hover:text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {isVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
};

export default PasswordInput;
