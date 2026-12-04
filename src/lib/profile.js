export const profileSections = [
    { title: 'Personal information', fields: [
        ['dateOfBirth', 'Date of birth', 'date'], ['ageGroup', 'Age group', 'select'],
        ['gender', 'Gender', 'select'], ['country', 'Country'], ['state', 'State'], ['city', 'City'], ['aboutMe', 'About me', 'textarea'],
    ] },
    { title: 'Professional and educational information', fields: [
        ['occupation', 'Occupation'], ['educationLevel', 'Education level', 'select'], ['currentRole', 'Current role or designation'], ['userCategory', 'User category', 'select'],
    ] },
];
export function profileCompletion(user) {
    const fields = ['profilePicture', ...profileSections.flatMap(section => section.fields.map(([key]) => key)), 'interests'];
    const filled = fields.filter(key => Array.isArray(user?.[key]) ? user[key].length > 0 : Boolean(user?.[key]?.trim())).length;
    return Math.round(filled / fields.length * 100);
}
