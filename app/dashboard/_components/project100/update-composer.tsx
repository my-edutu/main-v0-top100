"use client";

import { useProject100Locale } from "./language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "@/components/safe-image";
import { Check, ImagePlus } from "lucide-react";
import { ALLOWED_IMAGE_TYPES, validateUpload } from "@/lib/uploads/validate";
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
  const [publicStory, setPublicStory] = useState(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const readyToUpload = Boolean(file && permission && caption.trim().length >= 3);

  function selectFile(image: File | null) {
    setSaved(false);
    const validation = image && validateUpload(image);
    if (validation && !validation.ok) {
      if (!photoOnly) setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setError(validation.reason);
      return;
    }
    setPublicStory(false);
    setFile(image);
    setError("");
    if (photoOnly) {
      setPreview(image ? URL.createObjectURL(image) : "");
      setPermission(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (photoOnly && !readyToUpload)) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const form = new FormData();
      form.set("groupId", groupId);
      form.set("caption", caption);
      if (publicStory) form.set("publicStoryPermission", "confirmed");
      if (file) form.set("file", file);
      if (photoOnly) {
        form.set("purpose", "journey-photo");
        form.set("photoPermission", "confirmed");
      }
      await impactRequest(
        admin
          ? "/api/admin/project100/impact"
          : "/api/member/project100/impact/updates",
        { method: "POST", body: form },
      );
      setPublicStory(false);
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

  const errorMessage = error && <p className="p100-error" role="alert">{t(error)}</p>;

  const publicOption = <label className="p100-checkbox">
    <input type="checkbox" checked={publicStory} disabled={busy} onChange={event => setPublicStory(event.target.checked)} />
    {t("I have permission to publish this story and any photo on public impact profiles and the Project100 community reports page.")}
  </label>;

  if (photoOnly) return (
    <form className="p100-photos-form" data-has-photo={Boolean(file)} onSubmit={publish}>
      <div
        className="p100-photo-selection"
        data-dragging={dragging}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          if (!busy) setDragging(true);
          event.dataTransfer.dropEffect = busy ? "none" : "copy";
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (busy || !event.dataTransfer.files.length) return;
          if (event.dataTransfer.files.length > 1) {
            setSaved(false);
            setError("Choose one photo at a time.");
            return;
          }
          selectFile(event.dataTransfer.files[0]);
        }}
      >
        <input ref={fileRef} type="file" hidden accept={ALLOWED_IMAGE_TYPES.join(",")}
          aria-label={t("Choose a photo")} disabled={busy}
          onChange={event => {
            const image = event.target.files?.[0];
            if (image) selectFile(image);
          }} />
        {file ? (
          <>
            <Image src={preview} alt={t("Selected photo preview")} width={520} height={360} unoptimized className="p100-upload-preview" />
            <p className="p100-photo-name">{file.name}</p>
          </>
        ) : (
          <Image src="/project100/illustrations/journey-photos.svg" alt="" width={320} height={208} unoptimized className="p100-photo-picker-art" />
        )}
        <div className="p100-photo-picker-actions">
          <button ref={pickerButton} type="button" className={file ? "p100-photo-change" : "p100-primary"} disabled={busy}
            aria-describedby={file ? undefined : "p100-photo-formats"}
            onClick={() => {
              if (!fileRef.current) return;
              fileRef.current.value = "";
              fileRef.current.click();
            }}>
            {t(file ? "Change photo" : "Choose a photo")}
          </button>
          {file && (
            <button type="button" className="p100-photo-remove" disabled={busy} onClick={() => {
              if (fileRef.current) fileRef.current.value = "";
              selectFile(null);
              pickerButton.current?.focus();
            }}>
              {t("Remove photo")}
            </button>
          )}
        </div>
        {!file && (
          <>
            <p className="p100-photo-drop-hint">{t("Or drop it here")}</p>
            <p id="p100-photo-formats" className="p100-fine">{t("JPG, PNG or WebP, up to 5MB.")}</p>
          </>
        )}
      </div>

      {file && (
        <div className="p100-photo-details">
          <label>
            {t("Photo caption")}
            <textarea required minLength={3} maxLength={2000} value={caption}
              onChange={event => setCaption(event.target.value)} placeholder={t("What does this photo show?")}
              rows={3} disabled={busy} />
          </label>
          <label className="p100-checkbox p100-photo-permission">
            <span className="p100-photo-check">
              <input required type="checkbox" checked={permission} disabled={busy}
                onChange={event => setPermission(event.target.checked)} />
              <Check size={13} aria-hidden="true" />
            </span>
            {t("I have permission to share this photo with my Project100 group.")}
          </label>
          {publicOption}
          {errorMessage}
          <button className="p100-primary p100-photo-submit" disabled={busy || !readyToUpload}>
            {t(busy ? "Uploading…" : "Upload photo")}
          </button>
        </div>
      )}
      {!file && errorMessage}
      {saved && <p className="p100-success" role="status">{t("Photo shared in your group’s impact history.")}</p>}
    </form>
  );

  const filePicker = (
    <label className="p100-file">
      {admin && <ImagePlus size={18} aria-hidden="true" />}
      <span>{file ? file.name : t("Add a photo (optional)")}</span>
      <input
        ref={fileRef}
        type="file"
        aria-label={t("Add a photo")}
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        disabled={busy}
        onChange={event => selectFile(event.target.files?.[0] ?? null)}
      />
    </label>
  );
  return (
    <form onSubmit={publish} className="p100-composer">
      <label>
        {t("Impact update")}
        <textarea
          required
          minLength={3}
          maxLength={2000}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={t("Describe what your group did or what changed")}
          rows={3}
          disabled={busy}
        />
      </label>
      {publicOption}
      <div className="p100-composer-bottom">
        {filePicker}
        <button className="p100-primary" disabled={busy}>{busy ? t("Sharing…") : t("Share update")}</button>
      </div>
      <p className="p100-fine">{t("JPG, PNG or WebP, up to 5MB. Share only photos you have permission to share.")}</p>
      {errorMessage}
      {saved && (
        <p className="p100-success" role="status">
          {t("Update published to impact history.")}
        </p>
      )}
    </form>
  );
}
