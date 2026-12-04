import { ActionLink, Page, Panel } from "@/components/ui/Primitives";

export default function NotFound() {
  return <Page title="Page not found"><Panel className="vn-stack"><p>This route does not exist.</p><div><ActionLink href="/" tone="primary">Back to home</ActionLink></div></Panel></Page>;
}
