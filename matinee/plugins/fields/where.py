from matinee.plugins.core import register
from matinee.plugins.fields.base import Field


@register
class Where(Field):
    name = "where"
    label = "Watched at"
    description = "A field for where you watched: the cinema, the sofa, a service."
