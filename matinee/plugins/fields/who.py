from matinee.plugins.core import register
from matinee.plugins.fields.base import Field


@register
class Who(Field):
    name = "who"
    label = "Watched with"
    description = "A field for the people you watched with."
