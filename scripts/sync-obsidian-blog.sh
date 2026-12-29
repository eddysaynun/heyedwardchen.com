#!/bin/bash
set -euo pipefail

# Obsidian Blog Sync Script
# 从 Obsidian 博客 Git 仓库同步文章到当前 Astro 项目

DEFAULT_REPO_URL="git@github.com:eddysaynun/edward-obsidian-blog.git"
if [ -n "${OBSIDIAN_BLOG_TOKEN:-}" ] && [ -z "${OBSIDIAN_BLOG_REPO:-}" ]; then
  REPO_URL="https://x-access-token:${OBSIDIAN_BLOG_TOKEN}@github.com/eddysaynun/edward-obsidian-blog.git"
else
  REPO_URL="${OBSIDIAN_BLOG_REPO:-$DEFAULT_REPO_URL}"
fi
FALLBACK_REPO_URL="${OBSIDIAN_BLOG_FALLBACK_REPO:-}"
if [ "$REPO_URL" = "$DEFAULT_REPO_URL" ] && [ -z "$FALLBACK_REPO_URL" ]; then
  FALLBACK_REPO_URL="https://github.com/eddysaynun/edward-obsidian-blog.git"
fi
REPO_REF="${OBSIDIAN_BLOG_REF:-}"
SOURCE_SUBDIR="${OBSIDIAN_BLOG_SUBDIR:-}"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$PROJECT_ROOT"
TARGET="$PROJECT_ROOT/src/content/blog"
if [ -n "${PROJECT_BLOG:-}" ] && [ "$PROJECT_BLOG" != "$TARGET" ]; then
  echo "拒绝替换项目默认目录以外的路径" >&2
  exit 1
fi
if [ -L src ] || [ -L src/content ] || [ -L "$TARGET" ]; then
  echo "拒绝替换符号链接目录" >&2
  exit 1
fi
WORK_DIR="$(mktemp -d "$PROJECT_ROOT/.blog-sync.XXXXXX")"
cleanup() {
  if [ -d "$WORK_DIR/previous" ]; then
    echo "原目录保留在 $WORK_DIR/previous" >&2
    return
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

echo "同步 Obsidian 博客文章..."

CLONE_ARGS=(--depth 1)
if [ -n "$REPO_REF" ]; then
  CLONE_ARGS+=(--branch "$REPO_REF")
fi

if ! GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o StrictHostKeyChecking=accept-new}" git clone "${CLONE_ARGS[@]}" "$REPO_URL" "$WORK_DIR/repo"; then
  if [ "$FALLBACK_REPO_URL" = "$REPO_URL" ] || [ -z "$FALLBACK_REPO_URL" ]; then
    exit 1
  fi

  echo "SSH 同步失败，尝试使用 HTTPS 只读地址..." >&2
  GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o StrictHostKeyChecking=accept-new}" git clone "${CLONE_ARGS[@]}" "$FALLBACK_REPO_URL" "$WORK_DIR/repo"
fi

SOURCE_DIR="$(cd "$WORK_DIR/repo/$SOURCE_SUBDIR" && pwd -P)"
case "$SOURCE_DIR/" in
  "$WORK_DIR/repo/"*) ;;
  *) echo "源目录必须位于文章仓库内" >&2; exit 1 ;;
esac

# Keep the current collection intact until the copy and schema checks pass.
mkdir "$WORK_DIR/next"
find "$SOURCE_DIR" -type f -print0 > "$WORK_DIR/files"
while IFS= read -r -d '' source_file; do
  relative_path="${source_file#$SOURCE_DIR/}"
  case "$relative_path" in
    .git/*|.github/*|.obsidian/*|.trash/*|.DS_Store|.gitignore|README.md) continue ;;
  esac
  target_file="$WORK_DIR/next/$relative_path"
  mkdir -p "$(dirname "$target_file")"
  cp "$source_file" "$target_file"
done < "$WORK_DIR/files"

node --input-type=module - "$WORK_DIR" <<'NODE'
import { readNotes } from './scripts/read-notes.mjs';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
const next = process.argv[2] + '/next';
const previous = process.argv[2] + '/previous';
const target = 'src/content/blog';
const notes = readNotes(next);
if (!notes.length) throw new Error('没有可发布的 Markdown 文章，保留原目录。');
mkdirSync('src/content', { recursive: true });
if (existsSync(target)) renameSync(target, previous);
try {
  renameSync(next, target);
} catch (error) {
  if (existsSync(previous) && !existsSync(target)) renameSync(previous, target);
  throw error;
}
if (existsSync(previous)) rmSync(previous, { recursive: true });
console.log('同步完成，可发布文章 ' + notes.length + ' 篇');
NODE
