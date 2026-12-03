import { notFound } from "next/navigation";
import { DevDateTimeContextLab } from "@/app/components/dev-date-time-context-lab";

export default function DevUiPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <DevDateTimeContextLab />;
}