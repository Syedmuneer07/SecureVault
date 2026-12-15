import { archiveWriter } from "../lib/archiveWriter";

const writer = archiveWriter();
self.onmessage = ({ data }: MessageEvent<{ name: string; buffer: ArrayBuffer } | null>) => {
  try {
    if (data) {
      writer.add(data.name, data.buffer);
      self.postMessage("added");
    } else {
      self.postMessage(writer.finish());
    }
  } catch {
    self.postMessage("failed");
  }
};
