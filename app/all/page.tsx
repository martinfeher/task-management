import { TodoAppPage } from "../components/todo-app-page";

export default function AllPage() {
  return <TodoAppPage initialRoute={{ kind: "all" }} />;
}
