CREATE TRIGGER team_analysis_squad_revision
AFTER INSERT OR UPDATE OR DELETE ON public.match_squads
FOR EACH ROW EXECUTE FUNCTION public.touch_team_analysis_revision();