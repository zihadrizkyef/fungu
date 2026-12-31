import { Button } from "@/components/ui/button.js";

/**
 * Tombol Sign in with ChatGPT. Label persis "Continue with ChatGPT" di semua bahasa (pedoman
 * merek OpenAI); hitam di tema terang, putih di tema gelap. Tanpa logo: aset resmi belum ada
 * di repo (docs/fungu/chatgpt-sebagai-model.md §1).
 */
export function ContinueWithChatGptButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      size="sm"
      className="shrink-0 bg-black text-white hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/85"
      data-testid="chatgpt-continue"
      onClick={onClick}
    >
      Continue with ChatGPT
    </Button>
  );
}
