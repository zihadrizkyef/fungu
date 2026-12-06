export type Format = 'wide' | 'tall';

export type Stage = {x: number; y: number; w: number; h: number};

export type Geometry = {
  width: number;
  height: number;
  copyX: number;
  copyY: number;
  copyWidth: number;
  copyScale: number;
  stage: Stage;
};

export const geometry = (format: Format): Geometry =>
  format === 'wide'
    ? {
        width: 1920,
        height: 1080,
        copyX: 80,
        copyY: 476,
        copyWidth: 424,
        copyScale: 1,
        stage: {x: 560, y: 90, w: 1304, h: 900},
      }
    : {
        width: 1080,
        height: 1920,
        copyX: 64,
        copyY: 232,
        copyWidth: 952,
        copyScale: 1.06,
        stage: {x: 0, y: 700, w: 1080, h: 1080},
      };
