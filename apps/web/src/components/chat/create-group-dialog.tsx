"use client";

import type { GroupVisibility } from "@khoshgolpo/shared";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { DialogShell } from "@/components/chat/dialog-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateGroupMutation } from "@/hooks/use-group-data";
import { GroupApiError } from "@/lib/groups/api";
import { cn } from "@/lib/utils";

export function CreateGroupDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (conversationId: string) => void;
}) {
  const t = useTranslations("chat");
  const mutation = useCreateGroupMutation();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<GroupVisibility>("private");
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName("");
    setDescription("");
    setVisibility("private");
    setError(null);
  }

  function close() {
    reset();
    onClose();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    mutation.mutate(
      { name: name.trim(), description: description.trim(), visibility },
      {
        onSuccess: ({ group }) => {
          onCreated(group.conversationId);
          reset();
        },
        onError: (mutationError) => {
          setError(
            mutationError instanceof GroupApiError && mutationError.code === "GUEST_FORBIDDEN"
              ? t("guestGroupRestricted")
              : t("groupActionFailed"),
          );
        },
      },
    );
  }

  return (
    <DialogShell open={open} onClose={close} title={t("createGroup")}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="group-name">{t("groupName")}</Label>
          <Input
            id="group-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("groupNamePlaceholder")}
            maxLength={60}
            required
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="group-description">{t("groupDescription")}</Label>
          <textarea
            id="group-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("groupDescriptionPlaceholder")}
            maxLength={200}
            rows={3}
            className="border-input bg-background focus-within:border-ring focus-within:ring-ring/50 w-full rounded-md border px-3 py-2 text-sm outline-none focus-within:ring-[3px]"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("groupVisibility")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["public", "private"] as const).map((option) => (
              <label
                key={option}
                className={cn(
                  "border-input flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-sm",
                  visibility === option && "border-primary bg-accent",
                )}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name="visibility"
                    value={option}
                    checked={visibility === option}
                    onChange={() => setVisibility(option)}
                    className="accent-primary"
                  />
                  {option === "public" ? t("publicGroup") : t("privateGroup")}
                </span>
                <span className="text-muted-foreground text-xs">
                  {option === "public" ? t("publicGroupHint") : t("privateGroupHint")}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={mutation.isPending || name.trim().length === 0}>
            {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {mutation.isPending ? t("creatingGroup") : t("createGroup")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}
