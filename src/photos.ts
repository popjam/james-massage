import relaxation560 from "./assets/photos/relaxation-560.webp";
import relaxation1080 from "./assets/photos/relaxation-1080.webp";
import relaxationThumb from "./assets/photos/relaxation-thumb.webp";
import remedial560 from "./assets/photos/remedial-560.webp";
import remedial1080 from "./assets/photos/remedial-1080.webp";
import remedialThumb from "./assets/photos/remedial-thumb.webp";

export const photos = {
  relaxation: {
    src: relaxation560,
    srcSet: `${relaxation560} 560w, ${relaxation1080} 1080w`,
    thumb: relaxationThumb,
  },
  remedial: {
    src: remedial560,
    srcSet: `${remedial560} 560w, ${remedial1080} 1080w`,
    thumb: remedialThumb,
  },
};
