import type { Template } from '../../types'

/**
 * Positions below are the top-left corner of each object. fabric 7 measures
 * left/top from the object's centre by default, so the origin has to be
 * stated explicitly — without it the templates load mostly off the label.
 */
function templateJSON(objects: Record<string, unknown>[]): string {
  return JSON.stringify({
    version: '7.2.0',
    objects: objects.map(obj => ({ originX: 'left', originY: 'top', ...obj })),
  })
}

export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: 'default-address',
    name: 'Adress-Etikett',
    labelSizeId: 'dk-11201',
    createdAt: 0,
    updatedAt: 0,
    canvasJSON: templateJSON([
      {
        type: 'Textbox',
        left: 20,
        top: 15,
        width: 280,
        height: 30,
        text: 'Max Mustermann',
        fontSize: 24,
        fontWeight: 'bold',
        fontFamily: 'Arial',
        fill: '#000000',
      },
      {
        type: 'Textbox',
        left: 20,
        top: 50,
        width: 280,
        height: 25,
        text: 'Musterstrasse 42',
        fontSize: 18,
        fontFamily: 'Arial',
        fill: '#000000',
      },
      {
        type: 'Textbox',
        left: 20,
        top: 80,
        width: 280,
        height: 25,
        text: '3000 Bern',
        fontSize: 18,
        fontFamily: 'Arial',
        fill: '#000000',
      },
    ]),
  },
  {
    id: 'default-shipping',
    name: 'Versand-Etikett',
    labelSizeId: 'dk-11202',
    createdAt: 0,
    updatedAt: 0,
    canvasJSON: templateJSON([
      {
        type: 'Textbox',
        left: 20,
        top: 15,
        width: 330,
        height: 30,
        text: 'VERSAND',
        fontSize: 28,
        fontWeight: 'bold',
        fontFamily: 'Arial',
        fill: '#000000',
      },
      {
        type: 'Rect',
        left: 10,
        top: 50,
        width: 350,
        height: 1,
        fill: '#000000',
      },
      {
        type: 'Textbox',
        left: 20,
        top: 60,
        width: 330,
        height: 25,
        text: 'Empfänger Name',
        fontSize: 20,
        fontWeight: 'bold',
        fontFamily: 'Arial',
        fill: '#000000',
      },
      {
        type: 'Textbox',
        left: 20,
        top: 90,
        width: 330,
        height: 20,
        text: 'Strasse Nr.',
        fontSize: 16,
        fontFamily: 'Arial',
        fill: '#000000',
      },
      {
        type: 'Textbox',
        left: 20,
        top: 115,
        width: 330,
        height: 20,
        text: 'PLZ Ort',
        fontSize: 16,
        fontFamily: 'Arial',
        fill: '#000000',
      },
    ]),
  },
  {
    id: 'default-folder',
    name: 'Ordner-Etikett',
    labelSizeId: 'dk-11203',
    createdAt: 0,
    updatedAt: 0,
    canvasJSON: templateJSON([
      {
        type: 'Textbox',
        left: 10,
        top: 20,
        width: 180,
        height: 50,
        text: 'Ordner',
        fontSize: 20,
        fontWeight: 'bold',
        fontFamily: 'Arial',
        fill: '#000000',
        textAlign: 'center',
      },
    ]),
  },
]
