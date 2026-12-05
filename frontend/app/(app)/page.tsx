import { redirect } from "next/navigation";

/** No landing page: the dashboard is the home screen. */
export default function HomePage() {
  redirect("/dashboard");
}
