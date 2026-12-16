import { getDownloadURL, ref } from "firebase/storage";
import { ensureFirebase, getFirebaseStorage } from "./firebase";

const cache = new Map<string, string>();

export async function photoUrl(path: string) {
  const cached = cache.get(path);
  if (cached) return cached;
  ensureFirebase();
  const url = await getDownloadURL(ref(getFirebaseStorage(), path));
  cache.set(path, url);
  return url;
}
