/** Recordings live in a private storage bucket, in short parts that each play on their own. */
export interface Videos {
  uploadUrl(path: string): Promise<{ path: string; token: string }>;
  list(folder: string): Promise<string[]>;
  download(path: string): Promise<Blob>;
  viewUrls(paths: string[]): Promise<string[]>;
  removeFolder(folder: string): Promise<void>;
}

export function createVideos(db: any): Videos {
  const bucket = () => db.storage.from("interview-videos");
  const unwrap = <T>(result: { data: T; error: any }): T => {
    if (result.error) throw new Error(`storage: ${result.error.message}`);
    return result.data;
  };
  const list = async (folder: string) => {
    const files = unwrap<any[]>(await bucket().list(folder, { limit: 200, sortBy: { column: "name", order: "asc" } }));
    return (files || []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
  };
  return {
    list,
    async uploadUrl(path) {
      const data = unwrap<any>(await bucket().createSignedUploadUrl(path));
      return { path, token: data.token };
    },
    async download(path) {
      return unwrap<Blob>(await bucket().download(path));
    },
    async viewUrls(paths) {
      if (!paths.length) return [];
      return unwrap<any[]>(await bucket().createSignedUrls(paths, 3600)).map((u) => u.signedUrl);
    },
    async removeFolder(folder) {
      // A booking keeps one sub-folder per room, so look one level down as well.
      const top = unwrap<any[]>(await bucket().list(folder, { limit: 100 })) || [];
      const paths: string[] = [];
      for (const entry of top) paths.push(...(entry.id ? [`${folder}/${entry.name}`] : await list(`${folder}/${entry.name}`)));
      if (paths.length) unwrap(await bucket().remove(paths));
    },
  };
}
