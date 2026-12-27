import React, { useEffect, useState } from "react";
import { Radio, Plus, Compass, ArrowLeft, Send, X, Check } from "lucide-react";
import {
  createChannel,
  publishChannelPost,
  subscribeChannelPosts,
  toggleChannelFollow,
} from "../lib/orbitDb";
import { formatRelativeDate } from "../lib/crypto";
import type { ChannelInfo, ChannelPost, OrbitUser } from "../types/orbit";

interface ChannelsViewProps {
  currentUser: OrbitUser;
  channels: ChannelInfo[];
  followedIds: string[];
  onToggleFollowLocal: (channelId: string, follow: boolean) => void;
  onToast: (msg: string) => void;
}

export const ChannelsView: React.FC<ChannelsViewProps> = ({
  currentUser,
  channels,
  followedIds,
  onToggleFollowLocal,
  onToast,
}) => {
  const [tab, setTab] = useState<"following" | "discover">("following");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [posts, setPosts] = useState<ChannelPost[]>([]);
  const [draftPost, setDraftPost] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = channels.find((c) => c.id === selectedId) || null;
  const followSet = new Set(followedIds);

  useEffect(() => {
    if (!selectedId) {
      setPosts([]);
      return;
    }
    const unsub = subscribeChannelPosts(selectedId, setPosts);
    return () => unsub();
  }, [selectedId]);

  const visibleList =
    tab === "following"
      ? channels.filter((c) => c.ownerPhone === currentUser.phone || followSet.has(c.id))
      : channels;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    const res = await createChannel(currentUser, newName, newDesc);
    setBusy(false);
    if (res.ok && res.channel) {
      onToggleFollowLocal(res.channel.id, true);
      setSelectedId(res.channel.id);
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      onToast("Channel created.");
    } else {
      onToast(res.error || "Could not create channel.");
    }
  };

  const handleFollowToggle = async (c: ChannelInfo) => {
    const next = !followSet.has(c.id);
    onToggleFollowLocal(c.id, next);
    await toggleChannelFollow(c.id, currentUser.phone, next).catch(() => {});
    onToast(next ? `Following ${c.name}` : `Unfollowed ${c.name}`);
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !draftPost.trim()) return;
    const res = await publishChannelPost(currentUser, selected.id, draftPost);
    if (res.ok) setDraftPost("");
    else onToast(res.error || "Could not publish post.");
  };

  if (selected) {
    const isOwner = selected.ownerPhone === currentUser.phone;
    const isFollowed = followSet.has(selected.id) || isOwner;
    return (
      <div className="flex-1 flex flex-col h-full bg-[#f6f7f9] dark:bg-[#0c1016]">
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#131923] border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Back to channels"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                {selected.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                by {selected.ownerName}
              </p>
            </div>
          </div>
          {!isOwner && (
            <button
              type="button"
              onClick={() => handleFollowToggle(selected)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer min-h-[40px] ${
                isFollowed
                  ? "border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  : "bg-orange-600 text-white hover:bg-orange-700"
              }`}
            >
              {isFollowed ? "Following" : "Follow"}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6 space-y-3 max-w-3xl w-full mx-auto">
          {selected.description && (
            <p className="text-sm text-slate-600 dark:text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800">
              {selected.description}
            </p>
          )}
          {posts.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No updates posted in this channel yet.
            </div>
          ) : (
            posts.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
              >
                <p className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                  {p.text}
                </p>
                <p className="text-[11px] text-slate-400">
                  {p.authorName} · {formatRelativeDate(p.createdAt)}
                </p>
              </div>
            ))
          )}
        </div>

        {isOwner && (
          <form
            onSubmit={handlePost}
            className="px-4 py-3 bg-white dark:bg-[#131923] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={draftPost}
              onChange={(e) => setDraftPost(e.target.value)}
              placeholder="Broadcast an update to followers..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#1a2230] px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 min-h-[44px]"
            />
            <button
              type="submit"
              disabled={!draftPost.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-45 text-white text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              <Send className="w-4 h-4" />
              Post
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f6f7f9] dark:bg-[#0c1016] overflow-y-auto orbit-scroll">
      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 pb-24 md:pb-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              Channels
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Follow broadcast channels or start your own.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer shrink-0 whitespace-nowrap min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            Create Channel
          </button>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab("following")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === "following"
                ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Following
          </button>
          <button
            type="button"
            onClick={() => setTab("discover")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === "discover"
                ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Discover
          </button>
        </div>

        {visibleList.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <p className="font-display font-semibold text-slate-900 dark:text-white">
              {tab === "following" ? "You are not following any channels yet" : "No channels found yet"}
            </p>
            <p className="text-sm text-slate-500">
              {tab === "following"
                ? "Switch to Discover or create your own broadcast channel."
                : "Be the first to create a channel on Orbit."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleList.map((c) => {
              const isOwner = c.ownerPhone === currentUser.phone;
              const isFollowed = followSet.has(c.id) || isOwner;
              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <Radio className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white truncate">
                        {c.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                        {c.description || `Broadcast by ${c.ownerName}`}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {isOwner ? "Your channel" : c.ownerName}
                      </p>
                    </div>
                  </button>
                  {!isOwner && (
                    <button
                      type="button"
                      onClick={() => handleFollowToggle(c)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
                        isFollowed
                          ? "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          : "bg-orange-600 text-white hover:bg-orange-700"
                      }`}
                    >
                      {isFollowed && <Check className="w-3 h-3" />}
                      {isFollowed ? "Joined" : "Follow"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {createOpen && (
        <div
          className="fixed inset-0 z-[1300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 animate-orbit-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Create Channel
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Channel name"
              required
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
            />
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Description (optional)"
              rows={3}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 resize-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer min-h-[46px]"
            >
              {busy ? "Creating..." : "Create Channel"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
