
import { useNavigate } from "react-router-dom";
import FormWizard from "@/components/FormWizard";

const Onboarding = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="container mx-auto px-4 mb-8">
        <button 
          onClick={() => navigate("/dashboard")}
          className="flex items-center text-primary hover:underline"
        >
          ← Back to Dashboard
        </button>
      </div>
      <FormWizard />
    </div>
  );
};

export default Onboarding;
