
import { UiPreview } from './kit-gallery';

// Development-only gallery of the redesigned shell and shared components, with
// sample data (no API calls for table rows). Returns 404 in production builds.
export default function Page() {
  return <UiPreview />;
}
