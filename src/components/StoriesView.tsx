import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Send,
  Trash2,
  Image as ImageIcon,
  Type,
  MessageCircle,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { STORY_BACKGROUNDS } from "../lib/constants";
import { compressImageToDataUrl, formatRelativeDate, isSafeMediaUrl } from "../lib/crypto";
import {
  publishStory,
  deleteStory,
  subscribeStoryComments,
  addStoryComment,
} from "../lib/orbitDb";
import type { OrbitUser, StoryComment, StoryItem } from "../types/orbit";

interface StoriesViewProps {
  currentUser: OrbitUser;
  stories: StoryItem[];
  contactPhones: string[];
  onToast: (msg: string) => void;
}

export const StoriesView: React.FC<StoriesViewProps> = ({
  currentUser,
  stories,
  contactPhones,
  onToast,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerKind, setComposerKind] = useState<"text" | "image">("text");
  const [draftText, setDraftText] = useState("");
  const [draftBg, setDraftBg] = useState(STORY_BACKGROUNDS[0]);
  const [draftImg, setDraftImg] = useState("");
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Story viewer state
  const [activeGroupPhone, setActiveGroupPhone] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [comments, setComments] = useState<StoryComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [showComments, setShowComments] = useState(false);

  // Group active stories by owner
  const grouped = useMemo(() => {
    const map = new Map<string, { phone: string; name: string; avatar?: string; items: StoryItem[] }>();
    stories.forEach((st) => {
      const existing = map.get(st.ownerPhone);
      if (existing) {
        existing.items.push(st);
      } else {
        map.set(st.ownerPhone, {
          phone: st.ownerPhone,
          name: st.ownerName || st.ownerPhone,
          avatar: st.ownerAvatar,
          items: [st],
        });
      }
    });
    // Sort items chronologically inside each group
    map.forEach((g) => g.items.sort((a, b) => a.createdAt - b.createdAt));

    const all = Array.from(map.values());
    const mine = all.find((g) => g.phone === currentUser.phone) || null;
    const contactSet = new Set(contactPhones);
    const others = all
      .filter((g) => g.phone !== currentUser.phone)
      .sort((a, b) => {
        const ac = contactSet.has(a.phone) ? 0 : 1;
        const bc = contactSet.has(b.phone) ? 0 : 1;
        if (ac !== bc) return ac - bc;
        return (
          (b.items[b.items.length - 1]?.createdAt || 0) -
          (a.items[a.items.length - 1]?.createdAt || 0)
        );
      });
    return { mine, others, all };
  }, [stories, currentUser.phone, contactPhones]);

  const activeGroup = useMemo(
    () => grouped.all.find((g) => g.phone === activeGroupPhone) || null,
    [grouped.all, activeGroupPhone]
  );
  const activeStory = activeGroup?.items[activeIndex] || null;

  // Live comments subscription for current story
  useEffect(() => {
    if (!activeStory) {
      setComments([]);
      return;
    }
    const unsub = subscribeStoryComments(activeStory.ownerPhone, activeStory.id, setComments);
    return () => unsub();
  }, [activeStory]);

  // Auto-advance progress bar while viewing (paused when typing/comments open)
  useEffect(() => {
    if (!activeStory || paused || showComments) return;
    setProgress(0);
    const stepMs = 100;
    const totalMs = 6000;
    const t = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / totalMs) * 100;
        if (next >= 100) {
          goNext();
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.id, paused, showComments]);

  const openGroup = (phone: string) => {
    setActiveGroupPhone(phone);
    setActiveIndex(0);
    setProgress(0);
    setShowComments(false);
    setCommentText("");
  };

  const goNext = () => {
    if (!activeGroup) return;
    if (activeIndex < activeGroup.items.length - 1) {
      setActiveIndex((i) => i + 1);
      setProgress(0);
    } else {
      const gIdx = grouped.all.findIndex((g) => g.phone === activeGroup.phone);
      if (gIdx >= 0 && gIdx < grouped.all.length - 1) {
        setActiveGroupPhone(grouped.all[gIdx + 1].phone);
        setActiveIndex(0);
        setProgress(0);
      } else {
        setActiveGroupPhone(null);
      }
    }
  };

  const goPrev = () => {
    if (!activeGroup) return;
    if (activeIndex > 0) {
      setActiveIndex((i) => i - 1);
      setProgress(0);
    } else {
      const gIdx = grouped.all.findIndex((g) => g.phone === activeGroup.phone);
      if (gIdx > 0) {
        const prevG = grouped.all[gIdx - 1];
        setActiveGroupPhone(prevG.phone);
        setActiveIndex(Math.max(0, prevG.items.length - 1));
        setProgress(0);
      }
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.76);
      setDraftImg(dataUrl);
      setComposerKind("image");
    } catch {
      onToast("Could not load selected image.");
    }
    e.target.value = "";
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (composerKind === "text" && !draftText.trim()) {
      onToast("Write something for your story.");
      return;
    }
    if (composerKind === "image" && !draftImg) {
      onToast("Pick a photo for your story.");
      return;
    }
    setPosting(true);
    const res = await publishStory(currentUser, {
      kind: composerKind,
      text: draftText,
      mediaUrl: composerKind === "image" ? draftImg : "",
      bgColor: draftBg,
    });
    setPosting(false);
    if (res.ok) {
      setComposerOpen(false);
      setDraftText("");
      setDraftImg("");
      onToast("Story posted for 24 hours.");
    } else {
      onToast(res.error || "Could not post story.");
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    const res = await addStoryComment(
      currentUser,
      activeStory.ownerPhone,
      activeStory.id,
      commentText
    );
    setSendingComment(false);
    if (res.ok) {
      setCommentText("");
      setShowComments(true);
    } else {
      onToast(res.error || "Could not post comment.");
    }
  };

  const handleDeleteCurrentStory = async () => {
    if (!activeStory) return;
    await deleteStory(activeStory.ownerPhone, activeStory.id);
    onToast("Story deleted.");
    setActiveGroupPhone(null);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f6f7f9] dark:bg-[#0c1016] overflow-y-auto orbit-scroll">
      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              Stories
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Share 24-hour updates and comment on contacts&rsquo; stories.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer shrink-0 whitespace-nowrap min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            Add Story
          </button>
        </div>

        {/* My Story Card */}
        <section className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() =>
              grouped.mine ? openGroup(grouped.mine.phone) : setComposerOpen(true)
            }
            className="flex items-center gap-3.5 text-left flex-1 min-w-0 cursor-pointer"
          >
            <div className="relative">
              <Avatar
                name={currentUser.name}
                src={currentUser.avatarUrl}
                size="lg"
                ringColor={grouped.mine ? "#ea580c" : undefined}
              />
              {!grouped.mine && (
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-orange-600 text-white border-2 border-white dark:border-[#131923] flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white truncate">
                My Story
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {grouped.mine
                  ? `${grouped.mine.items.length} active · ${formatRelativeDate(grouped.mine.items[grouped.mine.items.length - 1].createdAt)}`
                  : "Tap to share a photo or text update"}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0 min-h-[40px]"
          >
            {grouped.mine ? "New" : "Create"}
          </button>
        </section>

        {/* Contacts' Stories Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Recent updates
          </h2>
          {grouped.others.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
              <p className="font-display font-semibold text-slate-900 dark:text-white">
                No contact stories right now
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                When your contacts post a story, it will appear right here for 24 hours.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {grouped.others.map((g) => {
                const latest = g.items[g.items.length - 1];
                return (
                  <button
                    key={g.phone}
                    type="button"
                    onClick={() => openGroup(g.phone)}
                    className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 h-56 text-left cursor-pointer transition-transform active:scale-[0.98]"
                    style={{ background: latest.bgColor || STORY_BACKGROUNDS[0] }}
                  >
                    {latest.kind === "image" && isSafeMediaUrl(latest.mediaUrl) ? (
                      <img
                        src={latest.mediaUrl}
                        alt={g.name}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center p-5">
                        <p className="text-white font-display font-semibold text-base text-center line-clamp-4">
                          {latest.text}
                        </p>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35" />
                    <div className="absolute top-3 left-3">
                      <Avatar name={g.name} src={g.avatar} size="sm" ringColor="#f97316" />
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <p className="font-display font-semibold text-sm truncate">{g.name}</p>
                      <p className="text-[11px] text-white/80">
                        {g.items.length} {g.items.length === 1 ? "story" : "stories"} ·{" "}
                        {formatRelativeDate(latest.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Add Story Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[1300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setComposerOpen(false)}
        >
          <form
            onSubmit={handlePublish}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-orbit-pop"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Post a Story
              </h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setComposerKind("text")}
                  className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    composerKind === "text"
                      ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Text Story
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComposerKind("image");
                    if (!draftImg) fileRef.current?.click();
                  }}
                  className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    composerKind === "image"
                      ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Photo Story
                </button>
              </div>

              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleImagePick}
              />

              {composerKind === "text" ? (
                <>
                  <div
                    className="rounded-2xl p-6 min-h-[190px] flex items-center justify-center"
                    style={{ background: draftBg }}
                  >
                    <textarea
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder="Write your update..."
                      maxLength={350}
                      className="w-full bg-transparent text-white placeholder:text-white/60 text-center font-display font-semibold text-xl resize-none focus:outline-none min-h-[120px]"
                    />
                  </div>
                  <div className="flex items-center gap-2.5 justify-center">
                    {STORY_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setDraftBg(bg)}
                        aria-label="Choose story background"
                        className={`w-8 h-8 rounded-full cursor-pointer transition-transform ${
                          draftBg === bg ? "ring-2 ring-offset-2 ring-orange-500 scale-110" : ""
                        }`}
                        style={{ background: bg }}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {draftImg ? (
                    <div className="relative rounded-2xl overflow-hidden bg-slate-900 h-56">
                      <img src={draftImg} alt="Preview" className="w-full h-full object-contain" />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-semibold cursor-pointer"
                      >
                        Change photo
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full h-44 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-2 text-slate-500 hover:border-orange-500 hover:text-orange-600 cursor-pointer"
                    >
                      <ImageIcon className="w-7 h-7" />
                      <span className="text-sm font-medium">Tap to upload a photo</span>
                    </button>
                  )}
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Add a caption (optional)..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={posting}
                className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer min-h-[46px]"
              >
                {posting ? "Posting..." : "Share Story"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Story Viewer with Live Comments */}
      {activeGroup && activeStory && (
        <div
          className="fixed inset-0 z-[1500] bg-black/95 flex items-center justify-center p-0 sm:p-4"
          onMouseDown={() => setPaused(true)}
          onMouseUp={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => setPaused(false)}
        >
          <div
            className="relative w-full h-full sm:max-w-[440px] sm:h-[88vh] sm:rounded-3xl overflow-hidden flex flex-col"
            style={{ background: activeStory.bgColor || STORY_BACKGROUNDS[0] }}
          >
            {/* Progress bars */}
            <div className="relative z-20 flex gap-1 px-3 pt-3">
              {activeGroup.items.map((st, idx) => (
                <div key={st.id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-100"
                    style={{
                      width:
                        idx < activeIndex ? "100%" : idx === activeIndex ? `${progress}%` : "0%",
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Header */}
            <div className="relative z-20 flex items-center justify-between gap-3 px-4 py-3 text-white bg-gradient-to-b from-black/50 to-transparent">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={activeGroup.name} src={activeGroup.avatar} size="sm" />
                <div className="min-w-0">
                  <p className="font-display font-semibold text-sm truncate">{activeGroup.name}</p>
                  <p className="text-[11px] text-white/80">
                    {formatRelativeDate(activeStory.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeStory.ownerPhone === currentUser.phone && (
                  <button
                    type="button"
                    onClick={handleDeleteCurrentStory}
                    aria-label="Delete story"
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveGroupPhone(null)}
                  aria-label="Close story"
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Story Body */}
            <div className="relative flex-1 flex items-center justify-center p-6 overflow-hidden">
              {activeStory.kind === "image" && isSafeMediaUrl(activeStory.mediaUrl) ? (
                <>
                  <img
                    src={activeStory.mediaUrl}
                    alt={activeStory.text || activeGroup.name}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-contain bg-black"
                  />
                  {activeStory.text && (
                    <div className="relative z-10 mt-auto w-full px-3 py-2.5 rounded-xl bg-black/55 text-white text-sm text-center backdrop-blur-sm">
                      {activeStory.text}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-white font-display font-bold text-2xl sm:text-3xl text-center leading-snug break-words">
                  {activeStory.text}
                </p>
              )}

              {/* Left / Right tap navigation */}
              <button
                type="button"
                aria-label="Previous story"
                onClick={goPrev}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/30 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next story"
                onClick={goNext}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/30 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer z-10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Comments Drawer (expanded) */}
            {showComments && (
              <div
                className="relative z-30 bg-[#111722]/95 border-t border-white/15 max-h-[42%] flex flex-col"
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 text-white">
                  <span className="text-xs font-semibold">
                    Comments ({comments.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowComments(false)}
                    className="text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Hide
                  </button>
                </div>
                <div className="overflow-y-auto orbit-scroll p-3 space-y-2.5">
                  {comments.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      No comments yet. Be the first to reply!
                    </p>
                  ) : (
                    comments.map((c) => (
                      <div key={c.id} className="flex items-start gap-2.5 text-white">
                        <Avatar name={c.authorName} src={c.authorAvatar} size="xs" />
                        <div className="flex-1 min-w-0 bg-white/10 rounded-xl px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">{c.authorName}</span>
                            <span className="text-[10px] text-white/60 shrink-0">
                              {formatRelativeDate(c.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-white/90 mt-0.5 break-words">{c.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Comment Composer Footer */}
            <form
              onSubmit={handleSendComment}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="relative z-30 flex items-center gap-2 p-3 bg-gradient-to-t from-black/80 via-black/60 to-transparent"
            >
              <button
                type="button"
                onClick={() => setShowComments((v) => !v)}
                className="relative w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Toggle story comments"
              >
                <MessageCircle className="w-4 h-4" />
                {comments.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-[10px] font-bold flex items-center justify-center">
                    {comments.length}
                  </span>
                )}
              </button>
              <input
                type="text"
                value={commentText}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment on this story..."
                className="flex-1 rounded-full bg-white/15 border border-white/25 px-4 py-2.5 text-sm text-white placeholder:text-white/65 focus:outline-none focus:bg-white/20"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || sendingComment}
                aria-label="Send comment"
                className="w-10 h-10 rounded-full bg-orange-600 hover:bg-orange-700 disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
