import { ArrowUpRight, CalendarDays, CheckSquare, ChevronDownCircle, Columns3, Hash, LayoutGrid, Link as LinkIcon, List, ListChecks, Table2, Type } from 'lucide-react';
import type { ReactNode } from 'react';
import type { TipoProp, TipoVista } from '../../data/bases';

export const iconoTipo: Record<TipoProp, ReactNode> = {
  texto: <Type />, numero: <Hash />, seleccion: <ChevronDownCircle />, multiseleccion: <ListChecks />, fecha: <CalendarDays />, casilla: <CheckSquare />, url: <LinkIcon />, relacion: <ArrowUpRight />,
};
export const iconoVista: Record<TipoVista, ReactNode> = {
  tabla: <Table2 />, tablero: <Columns3 />, calendario: <CalendarDays />, lista: <List />, galeria: <LayoutGrid />,
};
