// Contenido de ejemplo del primer espacio: enseña cómo se usa la app sin copiar textos de nadie.
import type { ID } from './db';
import { crearPagina } from './repo';
import { fechaISO } from './text';

export async function sembrar(espacioId: ID) {
  const inicio = await crearPagina({
    espacioId, titulo: 'Bienvenida', icono: '👋',
    cuerpo: `Esto es tu espacio de notas. Cada página es un archivo Markdown que puedes llevarte a cualquier parte.

## Lo básico

- Escribe \`/\` para insertar un bloque: encabezados, listas, tareas, avisos, código…
- Escribe \`[[\` para enlazar otra página. Si no existe, se crea al elegirla.
- Arrastra páginas en la barra lateral para meter unas dentro de otras.
- Pulsa **Ctrl K** para buscar y **Ctrl P** para ver todos los comandos.

## Prueba

- [x] Abrir esta página
- [ ] Crear una página nueva con el botón **+**
- [ ] Enlazar [[Ideas sueltas]] desde otra página y mirar el panel de enlaces

> [!tip]
> Las etiquetas como #primeros-pasos también sirven para encontrar cosas.
`,
  });
  const proy = await crearPagina({ espacioId, titulo: 'Proyectos', icono: '🚀', cuerpo: 'Aquí van los proyectos en marcha. Mira [[Web personal]].' });
  const web = await crearPagina({
    espacioId, padreId: proy.id, titulo: 'Web personal', icono: '🌐', propiedades: { tags: ['proyecto/web'], estado: 'En curso' },
    cuerpo: `Quiero una web sencilla con mis apuntes y proyectos. Las ideas están en [[Ideas sueltas]].

## Pendiente

- [x] Elegir dominio
- [ ] Escribir la portada
- [ ] Publicar la primera página

<details>
<summary>Notas técnicas</summary>

La web se generará desde las páginas publicadas de este espacio.

</details>
`,
  });
  await crearPagina({ espacioId, padreId: web.id, titulo: 'Ideas sueltas', icono: '💡', cuerpo: 'Una sección de proyectos, otra de apuntes y un modo oscuro. Volver a [[Web personal]]. #ideas' });
  await crearPagina({ espacioId, padreId: proy.id, titulo: 'Apuntes de Álgebra', icono: '📐', cuerpo: '## Espacios vectoriales\n\nUn conjunto con suma y producto por escalar que cumple los axiomas. #universidad\n\n```\nv + w = w + v\n```' });
  await crearPagina({ espacioId, titulo: 'Lecturas', icono: '📚', cuerpo: '- [ ] Terminar el libro que tengo empezado\n- [ ] Buscar algo sobre grafos\n\nRelacionado con Web personal, aunque no está enlazado.' });
  await crearPagina({ espacioId, titulo: 'Reunión', icono: '🗓️', esPlantilla: true, cuerpo: '**Fecha:** {{fecha}} {{hora}}\n\n## Asistentes\n\n- \n\n## Temas\n\n- \n\n## Acuerdos\n\n- [ ] ' });
  await crearPagina({ espacioId, titulo: 'Diario', icono: '📓', esPlantilla: true, cuerpo: '## Hoy\n\n- [ ] \n\n## Notas\n\n' });
  await crearPagina({ espacioId, titulo: fechaISO(), fechaDiaria: fechaISO(), cuerpo: `Primer día con la app. Empecé por [[Bienvenida]].` });
  return inicio;
}
