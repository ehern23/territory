import { project, type Start, type Size } from "./renderer";

let film: ReturnType<typeof project> | undefined;
self.onmessage = ({ data }: MessageEvent<Start | Size>) => {
  if ("canvas" in data) {
    film = project(data.canvas, data, data.hold, data.trace, (cue) => self.postMessage(cue));
  } else film?.resize(data);
};
