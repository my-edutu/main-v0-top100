"use client";

import { useProject100Locale } from "./language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "@/components/safe-image";
import { ImagePlus } from "lucide-react";
import { validateUpload } from "@/lib/uploads/validate";
import { impactRequest } from "./shared";

export function UpdateComposer({
  groupId,
  admin = false,
  onSaved,
  photoOnly = false,
}: {
  groupId: string;
  admin?: boolean;
  onSaved?: () => Promise<void>;
  photoOnly?: boolean;
}) {
  const { t } = useProject100Locale();
  const [caption, setCaption] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState("");
  const [permission, setPermission] = useState(false);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const fileRef = useRef<HTMLInputElement>(null);
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const form = new FormData();
      form.set("groupId", groupId);
      form.set("caption", caption);
      if (file) form.set("file", file);
      if (photoOnly) {
        form.set("purpose", "journey-photo");
        if (permission) form.set("photoPermission", "confirmed");
      }
      await impactRequest(
        admin
          ? "/api/admin/project100/impact"
          : "/api/member/project100/impact/updates",
        { method: "POST", body: form },
      );
      setCaption("");
      setFile(null);
      setPreview("");
      setPermission(false);
      if (fileRef.current) fileRef.current.value = "";
      setSaved(true);
      await onSaved?.();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The update could not be shared.",
      );
    } finally {
      setBusy(false);
    }
  }
  const filePicker = (
    <label className="p100-file">
      {admin && <ImagePlus size={18} aria-hidden="true" />}
      <span>{file ? file.name : photoOnly ? t("Choose a photo") : t("Add a photo (optional)")}</span>
      <input
        ref={fileRef}
        type="file"
        aria-label={photoOnly ? t("Choose a photo") : t("Add a photo")}
        required={photoOnly}
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(e) => {
          const image = e.target.files?.[0] ?? null;
          const validation = image && validateUpload(image);
          if (validation && !validation.ok) {
            setFile(null);
            setPreview("");
            setError(validation.reason);
            e.target.value = "";
          } else {
            setFile(image);
            setPreview(photoOnly && image ? URL.createObjectURL(image) : "");
            setError("");
          }
        }}
      />
    </label>
  );
  return (
    <form onSubmit={publish} className="p100-composer" data-photo-only={photoOnly}>
      {photoOnly && filePicker}
      {photoOnly && !file && <p className="p100-fine">{t("JPG, PNG or WebP, up to 5MB.")}</p>}
      {photoOnly && file && preview && <Image src={preview} alt={t("Selected photo preview")} width={520} height={320} unoptimized className="p100-upload-preview" />}
      <label>
        {photoOnly ? t("Photo caption") : t("Impact update")}
        <textarea
          required
          minLength={3}
          maxLength={2000}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={photoOnly ? t("What does this photo show?") : t("Describe what your group did or what changed")}
          rows={3}
          disabled={busy}
        />
      </label>
      {!photoOnly && <>
        <div className="p100-composer-bottom">
          {filePicker}
          <button className="p100-primary" disabled={busy}>{busy ? t("Sharing…") : t("Share update")}</button>
        </div>
        <p className="p100-fine">{t("JPG, PNG or WebP, up to 5MB. Share only photos you have permission to share.")}</p>
      </>}
      {photoOnly && <>
        <label className="p100-checkbox p100-photo-permission">
          <input required type="checkbox" checked={permission} disabled={busy} onChange={event => setPermission(event.target.checked)} />
          {t("I have permission to share this photo with my Project100 group.")}
        </label>
        <button className="p100-primary" disabled={busy}>{busy ? t("Uploading…") : t("Upload photo")}</button>
      </>}
      {error && (
        <p className="p100-error" role="alert">
          {t(error)}
        </p>
      )}
      {saved && (
        <p className="p100-success" role="status">
          {photoOnly ? t("Photo shared in your group’s impact history.") : t("Update published to impact history.")}
        </p>
      )}
    </form>
  );
}
