
import { Editor,Extension,type EditorOptions,type Extensions } from '@tiptap/core';
import { StarterKit,type StarterKitOptions } from '@tiptap/starter-kit';
import { Image } from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extension-placeholder';
import { CharacterCount } from '@tiptap/extension-character-count';
export interface HyRichTextEngineOptions{readonly editor:Partial<EditorOptions>;readonly starterKit:Partial<StarterKitOptions>;readonly extensions:Extensions;readonly placeholder:string;readonly limit:number|null;readonly images:boolean;}
/** Holds the placeholder of one editor in its storage, so HyRichText can change the text without rebuilding the editor. */
const PlaceholderText=Extension.create<{text:string},{text:string}>({name:'hyPlaceholderText',addOptions:()=>({text:''}),addStorage(){return{text:this.options.text};}});
export function createEditor(element:HTMLElement,options:HyRichTextEngineOptions):Editor{
 return new Editor({...options.editor,element,extensions:[StarterKit.configure({...options.starterKit,link:options.starterKit.link===false?false:{openOnClick:false,...options.starterKit.link}}),PlaceholderText.configure({text:options.placeholder}),
  // Keep the default showOnlyCurrent fast path: it redraws on any transaction, which HyRichText uses to show a new placeholder in place.
  Placeholder.configure({placeholder:({editor})=>(editor.storage as {hyPlaceholderText?:{text:string}}).hyPlaceholderText?.text??options.placeholder}),CharacterCount.configure({limit:options.limit}),...(options.images?[Image.configure({allowBase64:false})]:[]),...options.extensions]});
}
