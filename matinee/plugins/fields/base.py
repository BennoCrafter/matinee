from matinee.plugins.core import Plugin


class Field(Plugin):
    """An extra text field on every diary entry. `name` is its key in Entry.fields; both apps draw it by themselves."""

    kind = "field"
