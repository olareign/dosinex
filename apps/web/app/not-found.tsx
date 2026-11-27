import { Button } from "@/components/sp/Button";
import { AuthPanel } from "@/components/AuthPanel";

export default function NotFound() {
  return (
    <AuthPanel title="Page not found" lead="This page doesn’t exist, or it hasn’t been published yet.">
      <div>
        <Button href="/" variant="primary">
          Go to Dosinex
        </Button>
      </div>
    </AuthPanel>
  );
}
